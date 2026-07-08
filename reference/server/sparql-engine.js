/**
 * SPARQL→SQL 翻译引擎
 * 支持 OWL 核心查询模式，翻译为 SQLite 查询
 */

const { getDB } = require('./db');

// 预置前缀映射
const PREFIXES = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  owl: 'http://www.w3.org/2002/07/owl#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
};

/**
 * 执行 SPARQL 查询
 * @param {string} ontologyId - 本体 ID
 * @param {string} query - SPARQL 查询字符串
 * @returns {object} - { variables: [...], results: [...] }
 */
function executeSparql(ontologyId, query) {
  // 1. 解析查询
  const parsed = parseQuery(query, ontologyId);

  // 2. 翻译为 SQL
  const sql = translateToSQL(parsed, ontologyId);

  // 3. 执行查询
  const db = getDB();
  const results = db.prepare(sql.query).all(...sql.params);

  // 4. 格式化结果
  return formatResults(parsed.variables, results);
}

/**
 * 解析 SPARQL 查询
 */
function parseQuery(query, ontologyId) {
  const result = {
    variables: [],
    patterns: [],
    filters: [],
    orderBy: null,
    limit: null,
    prefixes: { ...PREFIXES },
  };

  // 清理查询（移除注释、标准化空白）
  let cleanQuery = query
    .replace(/#[^\n]*/g, '') // 移除注释
    .replace(/\s+/g, ' ')
    .trim();

  // 解析 PREFIX 声明
  const prefixRegex = /PREFIX\s+(\w+):\s*<([^>]+)>/gi;
  let match;
  while ((match = prefixRegex.exec(cleanQuery)) !== null) {
    result.prefixes[match[1]] = match[2];
  }

  // 添加本体命名空间前缀
  const ontologyRow = getDB().prepare('SELECT prefix, namespace FROM ontologies WHERE id = ?').get(ontologyId);
  if (ontologyRow && ontologyRow.prefix && ontologyRow.namespace) {
    result.prefixes[ontologyRow.prefix] = ontologyRow.namespace;
  }

  // 移除 PREFIX 声明
  cleanQuery = cleanQuery.replace(/PREFIX\s+\w+:\s*<[^>]+>\s*/gi, '');

  // 解析 SELECT 变量
  const selectMatch = cleanQuery.match(/SELECT\s+((?:\?\w+\s*)+)/i);
  if (selectMatch) {
    const varStr = selectMatch[1].trim();
    result.variables = varStr.split(/\s+/).map(v => v.replace('?', ''));
  }

  // 解析 WHERE 子句
  const whereMatch = cleanQuery.match(/WHERE\s*\{([^}]+)\}/i);
  if (whereMatch) {
    const whereClause = whereMatch[1].trim();
    result.patterns = parsePatterns(whereClause, result.prefixes);
  }

  // 解析 FILTER
  const filterRegex = /FILTER\s*\(([^)]+)\)/gi;
  while ((match = filterRegex.exec(cleanQuery)) !== null) {
    result.filters.push(parseFilter(match[1], result.prefixes));
  }

  // 解析 ORDER BY
  const orderMatch = cleanQuery.match(/ORDER\s+BY\s+(?:ASC|DESC)\s*\(\s*\?(\w+)\s*\)/i);
  if (orderMatch) {
    result.orderBy = {
      variable: orderMatch[1],
      direction: cleanQuery.match(/ORDER\s+BY\s+(ASC|DESC)/i)[1].toUpperCase(),
    };
  }

  // 解析 LIMIT
  const limitMatch = cleanQuery.match(/LIMIT\s+(\d+)/i);
  if (limitMatch) {
    result.limit = parseInt(limitMatch[1]);
  }

  return result;
}

/**
 * 解析三元组模式
 */
function parsePatterns(whereClause, prefixes) {
  const patterns = [];

  // 分割三元组（以 . 分隔）
  const triples = whereClause.split('.').map(t => t.trim()).filter(t => t.length > 0);

  for (const triple of triples) {
    // 匹配 ?s ?p ?o 或 ?s <uri> ?o
    const match = triple.match(/\?(\w+)\s+(\?(\w+)|<([^>]+)>|(\w+):(\w+))\s+(\?(\w+)|<([^>]+)>|"([^"]*)")/);
    if (match) {
      const pattern = {
        subject: match[1],
        predicate: null,
        object: null,
      };

      // 解析谓词
      if (match[3]) {
        pattern.predicate = { type: 'variable', value: match[3] };
      } else if (match[4]) {
        pattern.predicate = { type: 'uri', value: match[4] };
      } else if (match[5] && match[6]) {
        // 前缀:本地名
        const prefix = match[5];
        const local = match[6];
        pattern.predicate = { type: 'uri', value: (prefixes[prefix] || '') + local };
      }

      // 解析宾语
      if (match[8]) {
        pattern.object = { type: 'variable', value: match[8] };
      } else if (match[9]) {
        pattern.object = { type: 'uri', value: match[9] };
      } else if (match[10] !== undefined) {
        pattern.object = { type: 'literal', value: match[10] };
      }

      if (pattern.predicate) {
        patterns.push(pattern);
      }
    }
  }

  return patterns;
}

/**
 * 解析 FILTER
 */
function parseFilter(filterStr, prefixes) {
  // 支持 regex(?var, "pattern")
  const regexMatch = filterStr.match(/regex\s*\(\s*\?(\w+)\s*,\s*"([^"]+)"\s*(?:,\s*"(\w+)")?\s*\)/i);
  if (regexMatch) {
    return {
      type: 'regex',
      variable: regexMatch[1],
      pattern: regexMatch[2],
      flags: regexMatch[3] || '',
    };
  }

  // 支持 isLiteral(?var)
  const literalMatch = filterStr.match(/isLiteral\s*\(\s*\?(\w+)\s*\)/i);
  if (literalMatch) {
    return {
      type: 'isLiteral',
      variable: literalMatch[1],
    };
  }

  return null;
}

/**
 * 翻译为 SQL
 */
function translateToSQL(parsed, ontologyId) {
  const params = [];
  const conditions = [];
  const joins = [];
  const selectCols = [];

  // 分析模式，确定查询类型
  const patternTypes = analyzePatterns(parsed.patterns);

  // 根据模式类型生成 SQL
  let baseQuery = '';

  if (patternTypes.type === 'class_query') {
    // 查询概念
    baseQuery = 'SELECT c.id, c.iri, c.name, c.label, c.comment, c.parent_id, p.iri as parent_iri, p.label as parent_label FROM concepts c LEFT JOIN concepts p ON c.parent_id = p.id';
    conditions.push('c.ontology_id = ?');
    params.push(ontologyId);

    // 映射变量到列
    for (const v of parsed.variables) {
      if (v === 's' || v === 'subject') {
        selectCols.push('c.iri AS s');
      } else if (v === 'label' || v === 'name') {
        selectCols.push('COALESCE(c.label, c.name) AS label');
      } else if (v === 'comment') {
        selectCols.push('c.comment');
      } else if (v === 'parent' || v === 'superClass') {
        selectCols.push('p.iri AS parent');
      } else if (v === 'type') {
        selectCols.push("'owl:Class' AS type");
      }
    }
  } else if (patternTypes.type === 'property_query') {
    // 查询关系属性
    baseQuery = 'SELECT r.id, r.iri, r.name, r.comment, r.domain_id, r.range_id, d.label as domain_label, r2.label as range_label FROM relationships r LEFT JOIN concepts d ON r.domain_id = d.id LEFT JOIN concepts r2 ON r.range_id = r2.id';
    conditions.push('r.ontology_id = ?');
    params.push(ontologyId);

    for (const v of parsed.variables) {
      if (v === 's' || v === 'property') {
        selectCols.push('r.iri AS s');
      } else if (v === 'label' || v === 'name') {
        selectCols.push('r.name AS label');
      } else if (v === 'domain') {
        selectCols.push('d.iri AS domain');
      } else if (v === 'range') {
        selectCols.push('r2.iri AS range');
      } else if (v === 'type') {
        selectCols.push("'owl:ObjectProperty' AS type");
      }
    }
  } else if (patternTypes.type === 'instance_query') {
    // 查询实例
    baseQuery = 'SELECT i.id, i.iri, i.name, i.properties, c.iri as concept_iri, c.label as concept_label FROM instances i LEFT JOIN concepts c ON i.concept_id = c.id';
    conditions.push('i.ontology_id = ?');
    params.push(ontologyId);

    for (const v of parsed.variables) {
      if (v === 's' || v === 'instance') {
        selectCols.push('i.iri AS s');
      } else if (v === 'label' || v === 'name') {
        selectCols.push('i.name AS label');
      } else if (v === 'type' || v === 'class') {
        selectCols.push('c.iri AS type');
      }
    }
  } else {
    // 通用查询（返回所有元素）
    baseQuery = `
      SELECT iri, name, label, type FROM (
        SELECT iri, name, label, 'owl:Class' as type, ontology_id FROM concepts
        UNION ALL
        SELECT iri, name, name as label, 'owl:ObjectProperty' as type, ontology_id FROM relationships
        UNION ALL
        SELECT iri, name, name as label, 'owl:DatatypeProperty' as type, ontology_id FROM data_properties
        UNION ALL
        SELECT iri, name, name as label, 'owl:NamedIndividual' as type, ontology_id FROM instances
      ) AS all_elements
    `;
    conditions.push('ontology_id = ?');
    params.push(ontologyId);

    for (const v of parsed.variables) {
      if (v === 's' || v === 'subject') {
        selectCols.push('iri AS s');
      } else if (v === 'label' || v === 'name') {
        selectCols.push('COALESCE(label, name) AS label');
      } else if (v === 'type') {
        selectCols.push('type');
      }
    }
  }

  // 构建 SELECT 子句
  const selectClause = selectCols.length > 0 ? selectCols.join(', ') : '*';

  // 构建 WHERE 子句
  const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

  // 构建完整 SQL
  let sql = `SELECT ${selectClause} FROM (${baseQuery}) AS subquery ${whereClause}`;

  // 如果 baseQuery 已经有 FROM，直接使用
  if (baseQuery.includes('FROM')) {
    sql = baseQuery.replace(/SELECT[^F]+FROM/, `SELECT ${selectClause} FROM`) + (whereClause ? ' ' + whereClause : '');
  }

  // 添加 ORDER BY
  if (parsed.orderBy) {
    sql += ` ORDER BY ${parsed.orderBy.variable} ${parsed.orderBy.direction}`;
  }

  // 添加 LIMIT
  if (parsed.limit) {
    sql += ` LIMIT ${parsed.limit}`;
  }

  return { query: sql, params };
}

/**
 * 分析模式类型
 */
function analyzePatterns(patterns) {
  if (patterns.length === 0) {
    return { type: 'generic' };
  }

  // 检查是否有 rdf:type 模式
  const typePattern = patterns.find(p =>
    p.predicate?.value === 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type'
  );

  if (typePattern && typePattern.object?.type === 'uri') {
    const typeUri = typePattern.object.value;
    if (typeUri.includes('#Class') || typeUri.endsWith('Class')) {
      return { type: 'class_query' };
    } else if (typeUri.includes('#NamedIndividual') || typeUri.endsWith('NamedIndividual')) {
      return { type: 'instance_query' };
    } else if (typeUri.includes('#ObjectProperty') || typeUri.endsWith('ObjectProperty')) {
      return { type: 'property_query' };
    }
  }

  // 检查是否有 rdfs:subClassOf 模式
  const subClassPattern = patterns.find(p =>
    p.predicate?.value === 'http://www.w3.org/2000/01/rdf-schema#subClassOf'
  );
  if (subClassPattern) {
    return { type: 'class_query' };
  }

  // 检查是否有 rdfs:domain 或 rdfs:range 模式
  const domainPattern = patterns.find(p =>
    p.predicate?.value === 'http://www.w3.org/2000/01/rdf-schema#domain' ||
    p.predicate?.value === 'http://www.w3.org/2000/01/rdf-schema#range'
  );
  if (domainPattern) {
    return { type: 'property_query' };
  }

  return { type: 'generic' };
}

/**
 * 格式化结果为 SPARQL JSON 格式
 */
function formatResults(variables, rows) {
  const results = rows.map(row => {
    const result = {};
    for (const v of variables) {
      const value = row[v];
      if (value !== undefined && value !== null) {
        // 判断是 URI 还是字面量
        if (typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('urn:'))) {
          result[v] = { type: 'uri', value };
        } else {
          result[v] = { type: 'literal', value: String(value) };
        }
      }
    }
    return result;
  });

  return { variables, results };
}

module.exports = { executeSparql };
