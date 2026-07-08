const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const { XMLParser, XMLBuilder } = require('fast-xml-parser');
const multer = require('multer');
const { TurtleParser } = require('./turtle-parser');
const {
  saveUploadedFile, inferSchema, executeMapping,
} = require('./pipeline/csv-import');
const {
  parseRelationshipCsv,
} = require('./pipeline/relationship-csv-parser');
const {
  initDb, getDB, DB_PATH,
  rowToOntology, rowToConcept, rowToRelationship, rowToDataProperty, rowToInstance, rowToAxiom,
} = require('./db');
const { executeSparql } = require('./sparql-engine');

const app = express();
const PORT = 3001;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ============================================================
// 拼音映射（简化版，用于搜索）
// ============================================================
const pinyinMap = {
  '员': 'yuan', '工': 'gong', '部': 'bu', '门': 'men', '项': 'xiang', '目': 'mu',
  '产': 'chan', '品': 'pin', '客': 'ke', '户': 'hu', '管': 'guan', '理': 'li',
  '层': 'ceng', '技': 'ji', '术': 'shu', '人': 'ren', '销': 'xiao', '售': 'shou',
  '研': 'yan', '发': 'fa', '市': 'shi', '场': 'chang', '软': 'ruan', '件': 'jian',
  '硬': 'ying', '所': 'suo', '属': 'shu', '参': 'can', '与': 'yu', '负': 'fu',
  '责': 'ze', '开': 'kai', '服': 'fu', '务': 'wu', '上': 'shang', '级': 'ji',
  '主': 'zhu', '包': 'bao', '含': 'han', '子': 'zi', '购': 'gou', '买': 'mai',
  '姓': 'xing', '名': 'ming', '号': 'hao', '入': 'ru', '职': 'zhi', '日': 'ri',
  '期': 'qi', '编': 'bian', '码': 'ma', '称': 'cheng', '预': 'yu', '算': 'suan',
  '价': 'jia', '格': 'ge', '等': 'deng', '张': 'zhang', '三': 'san', '李': 'li',
  '四': 'si', '王': 'wang', '总': 'zong', '赵': 'zhao', '华': 'hua', '为': 'wei',
  '智': 'zhi', '识': 'shi', '谱': 'pu', '平': 'ping', '台': 'tai',
};

function toPinyin(str) {
  if (!str) return '';
  return str.split('').map(ch => pinyinMap[ch] || ch).join('');
}

// ============================================================
// API 路由
// ============================================================

// --- 本体管理 ---
app.get('/api/ontologies', (req, res) => {
  const rows = getDB().prepare('SELECT * FROM ontologies ORDER BY created_at DESC').all();
  res.json(rows.map(rowToOntology));
});

app.post('/api/ontologies', (req, res) => {
  const { name, prefix, namespace, description } = req.body;
  const now = new Date().toISOString();
  const ontology = {
    id: uuidv4(), name, prefix, namespace, description,
    version: '1.0.0', createdAt: now, updatedAt: now,
  };
  getDB().prepare(`INSERT INTO ontologies (id, name, prefix, namespace, description, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    ontology.id, ontology.name, ontology.prefix, ontology.namespace,
    ontology.description, ontology.version, ontology.createdAt, ontology.updatedAt
  );
  res.status(201).json(ontology);
});

app.delete('/api/ontologies/:id', (req, res) => {
  const { id } = req.params;
  const db = getDB();
  const ontology = db.prepare('SELECT * FROM ontologies WHERE id = ?').get(id);
  if (!ontology) return res.status(404).json({ error: '本体不存在' });

  // 级联删除所有关联数据
  db.prepare('DELETE FROM concepts WHERE ontology_id = ?').run(id);
  db.prepare('DELETE FROM relationships WHERE ontology_id = ?').run(id);
  db.prepare('DELETE FROM data_properties WHERE ontology_id = ?').run(id);
  db.prepare('DELETE FROM instances WHERE ontology_id = ?').run(id);
  db.prepare('DELETE FROM ontologies WHERE id = ?').run(id);

  res.json({ success: true, message: `本体「${ontology.name}」及其所有数据已删除` });
});

// --- 概念（类）管理 ---
app.get('/api/concepts', (req, res) => {
  const { ontologyId, search, keyword } = req.query;
  let rows;
  if (ontologyId) {
    rows = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId);
  } else {
    rows = getDB().prepare('SELECT * FROM concepts').all();
  }
  let results = rows.map(rowToConcept);

  if (search) {
    const s = search.toLowerCase();
    results = results.filter(c =>
      c.name.toLowerCase().includes(s) ||
      c.label.toLowerCase().includes(s) ||
      toPinyin(c.name).toLowerCase().includes(s) ||
      toPinyin(c.label).toLowerCase().includes(s)
    );
  }
  if (keyword) {
    const k = keyword.toLowerCase();
    results = results.filter(c =>
      c.name.toLowerCase().includes(k) || c.label.toLowerCase().includes(k) || (c.comment || '').toLowerCase().includes(k)
    );
  }
  res.json(results);
});

app.post('/api/concepts', (req, res) => {
  const { ontologyId, name, label, comment, parentId, icon } = req.body;
  const concept = {
    id: uuidv4(),
    ontologyId,
    name,
    iri: `http://example.org/enterprise#${name}`,
    label: label || name,
    comment: comment || '',
    parentId: parentId || null,
    icon: icon || '📌',
    createdAt: new Date().toISOString(),
  };
  getDB().prepare(`INSERT INTO concepts (id, ontology_id, name, iri, label, comment, parent_id, icon, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    concept.id, concept.ontologyId, concept.name, concept.iri,
    concept.label, concept.comment, concept.parentId, concept.icon, concept.createdAt
  );
  res.status(201).json(concept);
});

app.put('/api/concepts/:id', (req, res) => {
  const existing = getDB().prepare('SELECT * FROM concepts WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '概念不存在' });

  const updates = req.body;
  const setClauses = [];
  const values = [];
  const fieldMap = {
    name: 'name', label: 'label', comment: 'comment',
    parentId: 'parent_id', parent_id: 'parent_id',
    icon: 'icon', iri: 'iri', ontologyId: 'ontology_id',
  };
  for (const [key, col] of Object.entries(fieldMap)) {
    if (updates[key] !== undefined) {
      setClauses.push(`${col} = ?`);
      values.push(updates[key]);
    }
  }
  if (setClauses.length > 0) {
    values.push(req.params.id);
    getDB().prepare(`UPDATE concepts SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);
  }
  const updated = getDB().prepare('SELECT * FROM concepts WHERE id = ?').get(req.params.id);
  res.json(rowToConcept(updated));
});

app.delete('/api/concepts/:id', (req, res) => {
  const deleteTx = getDB().transaction((id) => {
    // 级联删除子概念
    getDB().prepare('DELETE FROM concepts WHERE parent_id = ?').run(id);
    // 级联删除相关关系和属性
    getDB().prepare('DELETE FROM relationships WHERE domain_id = ? OR range_id = ?').run(id, id);
    getDB().prepare('DELETE FROM data_properties WHERE domain_id = ?').run(id);
    getDB().prepare('DELETE FROM instances WHERE concept_id = ?').run(id);
    // 删除概念本身
    getDB().prepare('DELETE FROM concepts WHERE id = ?').run(id);
  });
  deleteTx(req.params.id);
  res.json({ success: true });
});

// --- 关系属性管理 ---
app.get('/api/relationships', (req, res) => {
  const { ontologyId } = req.query;
  let rows;
  if (ontologyId) {
    rows = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId);
  } else {
    rows = getDB().prepare('SELECT * FROM relationships').all();
  }
  res.json(rows.map(rowToRelationship));
});

app.post('/api/relationships', (req, res) => {
  const { ontologyId, name, comment, domainId, rangeId, characteristics, constraints } = req.body;
  const rel = {
    id: uuidv4(),
    ontologyId,
    name,
    iri: `http://example.org/enterprise#${name}`,
    comment: comment || '',
    domainId: domainId || null,
    rangeId: rangeId || null,
    characteristics: characteristics || [],
    constraints: constraints || {},
    createdAt: new Date().toISOString(),
  };
  getDB().prepare(`INSERT INTO relationships (id, ontology_id, name, iri, comment, domain_id, range_id, characteristics, constraints, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    rel.id, rel.ontologyId, rel.name, rel.iri, rel.comment,
    rel.domainId, rel.rangeId, JSON.stringify(rel.characteristics), JSON.stringify(rel.constraints), rel.createdAt
  );
  res.status(201).json(rel);
});

app.put('/api/relationships/:id', (req, res) => {
  const existing = getDB().prepare('SELECT * FROM relationships WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '关系不存在' });

  const updates = req.body;
  const setClauses = [];
  const values = [];
  const fieldMap = {
    name: 'name', comment: 'comment', iri: 'iri',
    domainId: 'domain_id', domain_id: 'domain_id',
    rangeId: 'range_id', range_id: 'range_id',
    ontologyId: 'ontology_id', label: 'comment',
  };
  for (const [key, col] of Object.entries(fieldMap)) {
    if (updates[key] !== undefined) {
      setClauses.push(`${col} = ?`);
      values.push(updates[key]);
    }
  }
  if (updates.characteristics !== undefined) {
    setClauses.push('characteristics = ?');
    values.push(JSON.stringify(updates.characteristics));
  }
  if (updates.constraints !== undefined) {
    setClauses.push('constraints = ?');
    values.push(JSON.stringify(updates.constraints));
  }
  if (setClauses.length > 0) {
    values.push(req.params.id);
    getDB().prepare(`UPDATE relationships SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);
  }
  const updated = getDB().prepare('SELECT * FROM relationships WHERE id = ?').get(req.params.id);
  res.json(rowToRelationship(updated));
});

app.delete('/api/relationships/:id', (req, res) => {
  getDB().prepare('DELETE FROM relationships WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// --- 数据属性管理 ---
app.get('/api/data-properties', (req, res) => {
  const { ontologyId } = req.query;
  let rows;
  if (ontologyId) {
    rows = getDB().prepare('SELECT * FROM data_properties WHERE ontology_id = ?').all(ontologyId);
  } else {
    rows = getDB().prepare('SELECT * FROM data_properties').all();
  }
  res.json(rows.map(rowToDataProperty));
});

app.post('/api/data-properties', (req, res) => {
  const { ontologyId, name, comment, domainId, dataType, constraints } = req.body;
  const dp = {
    id: uuidv4(),
    ontologyId,
    name,
    iri: `http://example.org/enterprise#${name}`,
    comment: comment || '',
    domainId: domainId || null,
    dataType: dataType || '字符串',
    constraints: constraints || {},
    createdAt: new Date().toISOString(),
  };
  getDB().prepare(`INSERT INTO data_properties (id, ontology_id, name, iri, comment, domain_id, data_type, constraints, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    dp.id, dp.ontologyId, dp.name, dp.iri, dp.comment,
    dp.domainId, dp.dataType, JSON.stringify(dp.constraints), dp.createdAt
  );
  res.status(201).json(dp);
});

app.put('/api/data-properties/:id', (req, res) => {
  const existing = getDB().prepare('SELECT * FROM data_properties WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '属性不存在' });

  const updates = req.body;
  const setClauses = [];
  const values = [];
  const fieldMap = {
    name: 'name', comment: 'comment', iri: 'iri',
    domainId: 'domain_id', domain_id: 'domain_id',
    dataType: 'data_type', data_type: 'data_type',
    ontologyId: 'ontology_id', label: 'comment',
  };
  for (const [key, col] of Object.entries(fieldMap)) {
    if (updates[key] !== undefined) {
      setClauses.push(`${col} = ?`);
      values.push(updates[key]);
    }
  }
  if (updates.constraints !== undefined) {
    setClauses.push('constraints = ?');
    values.push(JSON.stringify(updates.constraints));
  }
  if (setClauses.length > 0) {
    values.push(req.params.id);
    getDB().prepare(`UPDATE data_properties SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);
  }
  const updated = getDB().prepare('SELECT * FROM data_properties WHERE id = ?').get(req.params.id);
  res.json(rowToDataProperty(updated));
});

app.delete('/api/data-properties/:id', (req, res) => {
  getDB().prepare('DELETE FROM data_properties WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// --- 实例管理 ---
app.get('/api/instances', (req, res) => {
  const { ontologyId, conceptId, search } = req.query;
  let sql = 'SELECT * FROM instances WHERE 1=1';
  const params = [];
  if (ontologyId) { sql += ' AND ontology_id = ?'; params.push(ontologyId); }
  if (conceptId) { sql += ' AND concept_id = ?'; params.push(conceptId); }
  const rows = getDB().prepare(sql).all(...params);
  let results = rows.map(rowToInstance);

  if (search) {
    const s = search.toLowerCase();
    results = results.filter(i =>
      i.name.toLowerCase().includes(s) || toPinyin(i.name).toLowerCase().includes(s)
    );
  }
  res.json(results);
});

app.post('/api/instances', (req, res) => {
  const { ontologyId, conceptId, name, properties } = req.body;
  const inst = {
    id: uuidv4(),
    ontologyId,
    conceptId: conceptId || null,
    name,
    iri: `http://example.org/enterprise#inst_${name}`,
    properties: properties || {},
    createdAt: new Date().toISOString(),
  };
  getDB().prepare(`INSERT INTO instances (id, ontology_id, concept_id, name, iri, properties, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    inst.id, inst.ontologyId, inst.conceptId, inst.name,
    inst.iri, JSON.stringify(inst.properties), inst.createdAt
  );
  res.status(201).json(inst);
});

app.put('/api/instances/:id', (req, res) => {
  const existing = getDB().prepare('SELECT * FROM instances WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '实例不存在' });

  const updates = req.body;
  const setClauses = [];
  const values = [];
  const fieldMap = {
    name: 'name', iri: 'iri',
    conceptId: 'concept_id', concept_id: 'concept_id',
    ontologyId: 'ontology_id', label: 'name',
  };
  for (const [key, col] of Object.entries(fieldMap)) {
    if (updates[key] !== undefined) {
      setClauses.push(`${col} = ?`);
      values.push(updates[key]);
    }
  }
  if (updates.properties !== undefined) {
    setClauses.push('properties = ?');
    values.push(JSON.stringify(updates.properties));
  }
  if (setClauses.length > 0) {
    values.push(req.params.id);
    getDB().prepare(`UPDATE instances SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);
  }
  const updated = getDB().prepare('SELECT * FROM instances WHERE id = ?').get(req.params.id);
  res.json(rowToInstance(updated));
});

app.delete('/api/instances/:id', (req, res) => {
  getDB().prepare('DELETE FROM instances WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// --- 公理管理 ---
app.get('/api/axioms', (req, res) => {
  const { ontologyId } = req.query;
  if (!ontologyId) return res.json([]);
  const axioms = getDB().prepare('SELECT * FROM axioms WHERE ontology_id = ?').all(ontologyId).map(rowToAxiom);
  res.json(axioms);
});

app.post('/api/axioms', (req, res) => {
  const { ontologyId, axiomType, subjectId, objectId } = req.body;
  if (!ontologyId || !axiomType || !subjectId || !objectId) {
    return res.status(400).json({ error: '缺少必要参数' });
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  getDB().prepare('INSERT INTO axioms (id, ontology_id, axiom_type, subject_id, object_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, ontologyId, axiomType, subjectId, objectId, now);
  const created = getDB().prepare('SELECT * FROM axioms WHERE id = ?').get(id);
  res.json(rowToAxiom(created));
});

app.delete('/api/axioms/:id', (req, res) => {
  getDB().prepare('DELETE FROM axioms WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// --- 搜索（拼音 + 中文 + 关键词） ---
app.get('/api/search', (req, res) => {
  const { q, ontologyId } = req.query;
  if (!q) return res.json({ concepts: [], relationships: [], dataProperties: [], instances: [] });
  const s = q.toLowerCase();

  // 按 ontologyId 过滤数据源
  const ontFilter = ontologyId ? ' WHERE ontology_id = ?' : '';
  const ontParams = ontologyId ? [ontologyId] : [];
  const concepts = getDB().prepare(`SELECT * FROM concepts${ontFilter}`).all(...ontParams).map(rowToConcept);
  const relationships = getDB().prepare(`SELECT * FROM relationships${ontFilter}`).all(...ontParams).map(rowToRelationship);
  const dataProperties = getDB().prepare(`SELECT * FROM data_properties${ontFilter}`).all(...ontParams).map(rowToDataProperty);
  const instances = getDB().prepare(`SELECT * FROM instances${ontFilter}`).all(...ontParams).map(rowToInstance);

  const matchFn = (text) => {
    if (!text) return 0;
    const t = text.toLowerCase();
    if (t === s) return 3;           // 完全匹配
    if (t.startsWith(s)) return 2;   // 前缀匹配
    if (t.includes(s)) return 1;     // 包含匹配
    const py = toPinyin(text).toLowerCase();
    if (py.includes(s)) return 1;    // 拼音匹配
    return 0;
  };

  // 搜索概念
  const conceptResults = concepts
    .map(c => {
      const score = Math.max(matchFn(c.name), matchFn(c.label), matchFn(c.comment));
      return score > 0 ? { ...c, _score: score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b._score - a._score);

  // 搜索关系属性
  const relResults = relationships
    .map(r => {
      const score = Math.max(matchFn(r.name), matchFn(r.label), matchFn(r.comment));
      return score > 0 ? { ...r, _score: score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b._score - a._score);

  // 搜索数据属性
  const dpResults = dataProperties
    .map(d => {
      const score = Math.max(matchFn(d.name), matchFn(d.label), matchFn(d.comment));
      return score > 0 ? { ...d, _score: score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b._score - a._score);

  // 搜索实例
  const instResults = instances
    .map(i => {
      const score = Math.max(matchFn(i.name), matchFn(i.label));
      return score > 0 ? { ...i, _score: score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b._score - a._score);

  res.json({
    concepts: conceptResults,
    relationships: relResults,
    dataProperties: dpResults,
    instances: instResults,
  });
});

// --- 搜索建议（自动补全）---
app.get('/api/search/suggest', (req, res) => {
  const { ontologyId } = req.query;
  const ontFilter = ontologyId ? ' WHERE ontology_id = ?' : '';
  const ontParams = ontologyId ? [ontologyId] : [];

  const concepts = getDB().prepare(`SELECT * FROM concepts${ontFilter}`).all(...ontParams).map(rowToConcept);
  const relationships = getDB().prepare(`SELECT * FROM relationships${ontFilter}`).all(...ontParams).map(rowToRelationship);
  const dataProperties = getDB().prepare(`SELECT * FROM data_properties${ontFilter}`).all(...ontParams).map(rowToDataProperty);
  const instances = getDB().prepare(`SELECT * FROM instances${ontFilter}`).all(...ontParams).map(rowToInstance);

  // 生成热门建议（按引用频率排序的概念 Top 8）
  const hotConcepts = concepts
    .map(c => {
      const instCount = instances.filter(i => i.conceptId === c.id).length;
      const relCount = relationships.filter(r => r.domainId === c.id || r.rangeId === c.id).length;
      const dpCount = dataProperties.filter(d => d.domainId === c.id).length;
      return {
        text: c.label || c.name,
        type: '概念',
        icon: c.icon || '📌',
        id: c.id,
        refCount: instCount + relCount + dpCount,
      };
    })
    .sort((a, b) => b.refCount - a.refCount)
    .slice(0, 8);

  // 生成拼音速查（所有概念去重后的拼音映射）
  const pinyinSuggestions = concepts
    .map(c => ({
      chinese: c.label || c.name,
      pinyin: toPinyin(c.label || c.name).toLowerCase(),
      meaning: c.comment || '',
      id: c.id,
    }))
    .filter(p => p.chinese && p.pinyin)
    .slice(0, 12);

  // 关系属性建议
  const relSuggestions = relationships
    .map(r => ({ text: r.label || r.name, type: '关系属性', icon: '🔗', id: r.id }))
    .slice(0, 6);

  // 数据属性建议
  const dpSuggestions = dataProperties
    .map(d => ({ text: d.label || d.name, type: '数据属性', icon: '📊', id: d.id }))
    .slice(0, 6);

  res.json({
    hotSearches: [...hotConcepts, ...relSuggestions.slice(0, 3)],
    pinyinTable: pinyinSuggestions,
    quickLinks: [...relSuggestions, ...dpSuggestions],
    stats: {
      concepts: concepts.length,
      relationships: relationships.length,
      dataProperties: dataProperties.length,
      instances: instances.length,
    },
  });
});

// --- 图谱数据 ---
app.get('/api/graph', (req, res) => {
  const { ontologyId } = req.query;
  const ontFilter = ontologyId ? ' WHERE ontology_id = ?' : '';
  const ontParams = ontologyId ? [ontologyId] : [];

  const concepts = getDB().prepare(`SELECT * FROM concepts${ontFilter}`).all(...ontParams).map(rowToConcept);
  const relationships = getDB().prepare(`SELECT * FROM relationships${ontFilter}`).all(...ontParams).map(rowToRelationship);

  const conceptIds = concepts.map(c => `'${c.id}'`).join(',');
  const nodes = concepts.map(c => {
    let instanceCount = 0;
    if (conceptIds.length > 0) {
      const row = getDB().prepare(`SELECT COUNT(*) as c FROM instances WHERE concept_id = ?`).get(c.id);
      instanceCount = row.c;
    }
    return {
      id: c.id,
      label: c.label || c.name,
      icon: c.icon,
      parentId: c.parentId,
      instanceCount,
    };
  });

  const edges = relationships.map(r => ({
    id: r.id,
    source: r.domainId,
    target: r.rangeId,
    label: r.name,
  }));

  // 加入继承关系边
  concepts.filter(c => c.parentId).forEach(c => {
    edges.push({
      id: `inherit_${c.id}`,
      source: c.id,
      target: c.parentId,
      label: '继承',
      type: 'inheritance',
    });
  });

  res.json({ nodes, edges });
});

// --- 统计概览 ---
app.get('/api/statistics', (req, res) => {
  const ontologyCount = getDB().prepare('SELECT COUNT(*) as c FROM ontologies').get().c;
  const conceptCount = getDB().prepare('SELECT COUNT(*) as c FROM concepts').get().c;
  const relationshipCount = getDB().prepare('SELECT COUNT(*) as c FROM relationships').get().c;
  const dataPropertyCount = getDB().prepare('SELECT COUNT(*) as c FROM data_properties').get().c;
  const instanceCount = getDB().prepare('SELECT COUNT(*) as c FROM instances').get().c;
  res.json({ ontologyCount, conceptCount, relationshipCount, dataPropertyCount, instanceCount });
});

// --- SPARQL 查询 ---
app.post('/api/sparql/:ontologyId', (req, res) => {
  const { ontologyId } = req.params;
  const { query } = req.body;

  if (!query) {
    return res.status(400).json({ error: '缺少查询语句' });
  }

  const ontologyRow = getDB().prepare('SELECT * FROM ontologies WHERE id = ?').get(ontologyId);
  if (!ontologyRow) {
    return res.status(404).json({ error: '本体不存在' });
  }

  try {
    const startTime = Date.now();
    const result = executeSparql(ontologyId, query);
    const duration = Date.now() - startTime;
    res.json({ ...result, duration });
  } catch (err) {
    console.error('SPARQL 查询错误:', err);
    res.status(400).json({ error: '查询执行失败: ' + err.message });
  }
});

// --- SPARQL 查询 ---
app.post('/api/sparql/:ontologyId', (req, res) => {
  const { ontologyId } = req.params;
  const { query } = req.body;

  if (!query) {
    return res.status(400).json({ error: '缺少查询语句' });
  }

  try {
    const result = executeSparql(ontologyId, query);
    res.json(result);
  } catch (err) {
    console.error('SPARQL 查询错误:', err);
    res.status(400).json({ error: '查询执行失败: ' + err.message });
  }
});

// --- 导出本体（JSON-LD 格式） ---
app.get('/api/export/:ontologyId', (req, res) => {
  const { ontologyId } = req.params;
  const ontologyRow = getDB().prepare('SELECT * FROM ontologies WHERE id = ?').get(ontologyId);
  if (!ontologyRow) return res.status(404).json({ error: '本体不存在' });
  const ontology = rowToOntology(ontologyRow);

  const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
  const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
  const dataProperties = getDB().prepare('SELECT * FROM data_properties WHERE ontology_id = ?').all(ontologyId).map(rowToDataProperty);
  const instances = getDB().prepare('SELECT * FROM instances WHERE ontology_id = ?').all(ontologyId).map(rowToInstance);

  const exportData = {
    '@context': {
      [ontology.prefix]: ontology.namespace,
      'rdfs': 'http://www.w3.org/2000/01/rdf-schema#',
      'owl': 'http://www.w3.org/2002/07/owl#',
    },
    '@graph': [
      ...concepts.map(c => ({
        '@id': c.iri,
        '@type': 'owl:Class',
        'rdfs:label': c.label,
        'rdfs:comment': c.comment,
        'rdfs:subClassOf': c.parentId ? concepts.find(p => p.id === c.parentId)?.iri : undefined,
      })),
      ...relationships.map(r => ({
        '@id': r.iri,
        '@type': 'owl:ObjectProperty',
        'rdfs:label': r.name,
        'rdfs:comment': r.comment,
        'rdfs:domain': concepts.find(c => c.id === r.domainId)?.iri,
        'rdfs:range': concepts.find(c => c.id === r.rangeId)?.iri,
      })),
      ...dataProperties.map(d => ({
        '@id': d.iri,
        '@type': 'owl:DatatypeProperty',
        'rdfs:label': d.name,
        'rdfs:comment': d.comment,
        'rdfs:domain': concepts.find(c => c.id === d.domainId)?.iri,
      })),
      ...instances.map(i => ({
        '@id': i.iri,
        '@type': concepts.find(c => c.id === i.conceptId)?.iri,
        'rdfs:label': i.name,
        ...i.properties,
      })),
    ],
  };

  res.json(exportData);
});

// ============================================================
// OWL/XML 导出
// ============================================================
function buildOwlXml(ontologyId) {
  const ontologyRow = getDB().prepare('SELECT * FROM ontologies WHERE id = ?').get(ontologyId);
  if (!ontologyRow) return null;
  const ontology = rowToOntology(ontologyRow);

  const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
  const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
  const dataProperties = getDB().prepare('SELECT * FROM data_properties WHERE ontology_id = ?').all(ontologyId).map(rowToDataProperty);
  const instances = getDB().prepare('SELECT * FROM instances WHERE ontology_id = ?').all(ontologyId).map(rowToInstance);
  const axioms = getDB().prepare('SELECT * FROM axioms WHERE ontology_id = ?').all(ontologyId).map(rowToAxiom);

  const conceptMap = {};
  concepts.forEach(c => { conceptMap[c.id] = c; });

  const relationshipMap = {};
  relationships.forEach(r => { relationshipMap[r.id] = r; });

  // prefix 必须是非空合法 XML NCName
  const prefix = (ontology.prefix && /^[a-zA-Z_][a-zA-Z0-9_.-]*$/.test(ontology.prefix)) ? ontology.prefix : 'onto';
  const ns = ontology.namespace || `http://example.org/${prefix}#`;

  // 使用字符串拼接，因为 XMLBuilder 不支持同一节点下多个同名子元素
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"\n`;
  xml += `         xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#"\n`;
  xml += `         xmlns:owl="http://www.w3.org/2002/07/owl#"\n`;
  xml += `         xmlns:xsd="http://www.w3.org/2001/XMLSchema#"\n`;
  xml += `         xmlns:${prefix}="${ns}">\n\n`;

  // Ontology declaration
  xml += `  <owl:Ontology rdf:about="${ns}">\n`;
  xml += `    <rdfs:label xml:lang="zh">${escXml(ontology.name)}</rdfs:label>\n`;
  if (ontology.description) {
    xml += `    <rdfs:comment xml:lang="zh">${escXml(ontology.description)}</rdfs:comment>\n`;
  }
  xml += `  </owl:Ontology>\n\n`;

  // Classes with owl:Restriction
  for (const c of concepts) {
    xml += `  <owl:Class rdf:about="${c.iri}">\n`;
    if (c.parentId && conceptMap[c.parentId]) {
      xml += `    <rdfs:subClassOf rdf:resource="${conceptMap[c.parentId].iri}"/>\n`;
    }

    // 生成该概念的 owl:Restriction（关系属性）
    const rels = relationships.filter(r => r.domainId === c.id);
    for (const rel of rels) {
      if (!rel.rangeId || !conceptMap[rel.rangeId]) continue;
      const constraints = rel.constraints || {};
      const minCard = constraints.minCardinality || 0;
      const maxCard = constraints.maxCardinality; // -1 或 undefined 表示无限制

      // owl:minCardinality
      if (minCard > 0) {
        xml += `    <rdfs:subClassOf>\n`;
        xml += `      <owl:Restriction>\n`;
        xml += `        <owl:onProperty rdf:resource="${rel.iri}"/>\n`;
        xml += `        <owl:minCardinality rdf:datatype="http://www.w3.org/2001/XMLSchema#nonNegativeInteger">${minCard}</owl:minCardinality>\n`;
        xml += `      </owl:Restriction>\n`;
        xml += `    </rdfs:subClassOf>\n`;
      }

      // owl:maxCardinality
      if (maxCard !== undefined && maxCard >= 0) {
        xml += `    <rdfs:subClassOf>\n`;
        xml += `      <owl:Restriction>\n`;
        xml += `        <owl:onProperty rdf:resource="${rel.iri}"/>\n`;
        xml += `        <owl:maxCardinality rdf:datatype="http://www.w3.org/2001/XMLSchema#nonNegativeInteger">${maxCard}</owl:maxCardinality>\n`;
        xml += `      </owl:Restriction>\n`;
        xml += `    </rdfs:subClassOf>\n`;
      }

      // owl:allValuesFrom（值域约束）
      xml += `    <rdfs:subClassOf>\n`;
      xml += `      <owl:Restriction>\n`;
      xml += `        <owl:onProperty rdf:resource="${rel.iri}"/>\n`;
      xml += `        <owl:allValuesFrom rdf:resource="${conceptMap[rel.rangeId].iri}"/>\n`;
      xml += `      </owl:Restriction>\n`;
      xml += `    </rdfs:subClassOf>\n`;
    }

    // 生成该概念的 owl:Restriction（数据属性）
    const dps = dataProperties.filter(d => d.domainId === c.id);
    for (const dp of dps) {
      const constraints = dp.constraints || {};
      const minCard = constraints.minCardinality || 0;

      // owl:minCardinality（必填属性）
      if (minCard > 0) {
        xml += `    <rdfs:subClassOf>\n`;
        xml += `      <owl:Restriction>\n`;
        xml += `        <owl:onProperty rdf:resource="${dp.iri}"/>\n`;
        xml += `        <owl:minCardinality rdf:datatype="http://www.w3.org/2001/XMLSchema#nonNegativeInteger">${minCard}</owl:minCardinality>\n`;
        xml += `      </owl:Restriction>\n`;
        xml += `    </rdfs:subClassOf>\n`;
      }
    }

    // 导出公理：equivalentClass 和 disjointWith
    const classAxioms = axioms.filter(a =>
      (a.axiomType === 'equivalentClass' || a.axiomType === 'disjointWith') &&
      a.subjectId === c.id
    );
    for (const axiom of classAxioms) {
      const targetConcept = conceptMap[axiom.objectId];
      if (targetConcept) {
        if (axiom.axiomType === 'equivalentClass') {
          xml += `    <owl:equivalentClass rdf:resource="${targetConcept.iri}"/>\n`;
        } else if (axiom.axiomType === 'disjointWith') {
          xml += `    <owl:disjointWith rdf:resource="${targetConcept.iri}"/>\n`;
        }
      }
    }

    if (c.label) xml += `    <rdfs:label xml:lang="zh">${escXml(c.label)}</rdfs:label>\n`;
    if (c.comment) xml += `    <rdfs:comment xml:lang="zh">${escXml(c.comment)}</rdfs:comment>\n`;
    xml += `  </owl:Class>\n\n`;
  }

  // Object Properties
  for (const r of relationships) {
    xml += `  <owl:ObjectProperty rdf:about="${r.iri}">\n`;
    if (r.domainId && conceptMap[r.domainId]) {
      xml += `    <rdfs:domain rdf:resource="${conceptMap[r.domainId].iri}"/>\n`;
    }
    if (r.rangeId && conceptMap[r.rangeId]) {
      xml += `    <rdfs:range rdf:resource="${conceptMap[r.rangeId].iri}"/>\n`;
    }
    if (r.name) xml += `    <rdfs:label xml:lang="zh">${escXml(r.name)}</rdfs:label>\n`;
    if (r.comment) xml += `    <rdfs:comment xml:lang="zh">${escXml(r.comment)}</rdfs:comment>\n`;
    // 特征映射
    if (r.characteristics) {
      if (r.characteristics.includes('函数型')) xml += `    <rdf:type rdf:resource="http://www.w3.org/2002/07/owl#FunctionalProperty"/>\n`;
      if (r.characteristics.includes('对称型')) xml += `    <rdf:type rdf:resource="http://www.w3.org/2002/07/owl#SymmetricProperty"/>\n`;
      if (r.characteristics.includes('传递型')) xml += `    <rdf:type rdf:resource="http://www.w3.org/2002/07/owl#TransitiveProperty"/>\n`;
      if (r.characteristics.includes('反函数型')) xml += `    <rdf:type rdf:resource="http://www.w3.org/2002/07/owl#InverseFunctionalProperty"/>\n`;
    }
    // subPropertyOf 导出
    if (r.subPropertyId && conceptMap[r.subPropertyId]) {
      xml += `    <rdfs:subPropertyOf rdf:resource="${conceptMap[r.subPropertyId].iri}"/>\n`;
    } else if (r.subPropertyId) {
      // subPropertyId 指向另一个关系（属性），需要在 relationships 中查找
      const parentRel = relationships.find(pr => pr.id === r.subPropertyId);
      if (parentRel) {
        xml += `    <rdfs:subPropertyOf rdf:resource="${parentRel.iri}"/>\n`;
      }
    }
    // inverseOf 公理导出
    const inverseAxiom = axioms.find(a => a.axiomType === 'inverseOf' && a.subjectId === r.id);
    if (inverseAxiom) {
      const inverseRel = relationships.find(rel => rel.id === inverseAxiom.objectId);
      if (inverseRel) {
        xml += `    <owl:inverseOf rdf:resource="${inverseRel.iri}"/>\n`;
      }
    }
    xml += `  </owl:ObjectProperty>\n\n`;
  }

  // Data Properties
  const xsdTypeMap = {
    '字符串': 'http://www.w3.org/2001/XMLSchema#string',
    '数值': 'http://www.w3.org/2001/XMLSchema#integer',
    '布尔': 'http://www.w3.org/2001/XMLSchema#boolean',
    '日期': 'http://www.w3.org/2001/XMLSchema#dateTime',
  };
  for (const d of dataProperties) {
    xml += `  <owl:DatatypeProperty rdf:about="${d.iri}">\n`;
    if (d.domainId && conceptMap[d.domainId]) {
      xml += `    <rdfs:domain rdf:resource="${conceptMap[d.domainId].iri}"/>\n`;
    }
    xml += `    <rdfs:range rdf:resource="${xsdTypeMap[d.dataType] || xsdTypeMap['字符串']}"/>\n`;
    if (d.name) xml += `    <rdfs:label xml:lang="zh">${escXml(d.name)}</rdfs:label>\n`;
    if (d.comment) xml += `    <rdfs:comment xml:lang="zh">${escXml(d.comment)}</rdfs:comment>\n`;
    xml += `  </owl:DatatypeProperty>\n\n`;
  }

  // Individuals
  for (const inst of instances) {
    const conceptObj = conceptMap[inst.conceptId];
    xml += `  <owl:NamedIndividual rdf:about="${inst.iri}">\n`;
    if (conceptObj) {
      xml += `    <rdf:type rdf:resource="${conceptObj.iri}"/>\n`;
    }
    if (inst.name) xml += `    <rdfs:label xml:lang="zh">${escXml(inst.name)}</rdfs:label>\n`;
    // 数据属性值
    if (inst.properties) {
      for (const [propName, propValue] of Object.entries(inst.properties)) {
        const dp = dataProperties.find(d => d.name === propName);
        if (dp) {
          xml += `    <${prefix}:${escXml(propName)}>${escXml(String(propValue))}</${prefix}:${escXml(propName)}>\n`;
        }
      }
    }
    xml += `  </owl:NamedIndividual>\n\n`;
  }

  xml += `</rdf:RDF>\n`;
  return xml;
}

app.get('/api/export/:ontologyId/owl', (req, res) => {
  const { ontologyId } = req.params;
  const xml = buildOwlXml(ontologyId);
  if (!xml) return res.status(404).json({ error: '本体不存在' });

  const ontologyRow = getDB().prepare('SELECT * FROM ontologies WHERE id = ?').get(ontologyId);
  const ontology = rowToOntology(ontologyRow);
  res.setHeader('Content-Type', 'application/rdf+xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(ontology.name)}.owl"`);
  res.send(xml);
});

// ============================================================
// OWL/XML 导入
// ============================================================

/**
 * 从 IRI 中提取本地名称
 */
function extractLocalName(iri) {
  if (!iri) return '';
  const hashIdx = iri.lastIndexOf('#');
  if (hashIdx >= 0) return iri.substring(hashIdx + 1);
  const slashIdx = iri.lastIndexOf('/');
  if (slashIdx >= 0) return iri.substring(slashIdx + 1);
  return iri;
}

/**
 * 解析相对IRI为完整IRI
 * 支持 #ClassName、ClassName、完整IRI 等格式
 */
function resolveIri(iri, baseNamespace) {
  if (!iri) return null;
  // 已经是完整IRI（包含 :// 或 urn:）
  if (iri.includes('://') || iri.startsWith('urn:')) {
    return iri;
  }
  // 相对IRI以 # 开头
  if (iri.startsWith('#')) {
    return baseNamespace + iri.substring(1);
  }
  // 相对IRI不以 # 开头，直接追加到命名空间
  return baseNamespace + iri;
}

/**
 * 从 rdfs:label 中提取文本值
 */
function extractLabel(labelNode) {
  if (!labelNode) return '';
  if (typeof labelNode === 'string') return labelNode;
  if (typeof labelNode === 'object') {
    if (labelNode['#text']) return String(labelNode['#text']);
    // 如果是数组（多个 label），取第一个
    if (Array.isArray(labelNode)) {
      return extractLabel(labelNode[0]);
    }
  }
  return '';
}

/**
 * 从 rdfs:comment 中提取文本值
 */
function extractComment(commentNode) {
  return extractLabel(commentNode); // 结构相同
}

/**
 * 从 rdf:resource 属性中提取 IRI
 */
function extractResource(node) {
  if (!node) return null;
  if (typeof node === 'string') return node;
  if (typeof node === 'object') {
    // 模式1: <rdfs:subClassOf rdf:resource="#ClassName"/>
    if (node['@_rdf:resource']) return node['@_rdf:resource'];
    // 模式2: <rdfs:subClassOf rdf:about="#ClassName"/>
    if (node['@_rdf:about']) return node['@_rdf:about'];
    // 模式3: <rdfs:subClassOf><owl:Class rdf:about="#ClassName"/></rdfs:subClassOf>
    // 注意：owl:Class 可能是数组（isArray 配置）或单个对象
    if (node['owl:Class']) {
      const owlClass = Array.isArray(node['owl:Class']) ? node['owl:Class'][0] : node['owl:Class'];
      if (owlClass && owlClass['@_rdf:about']) {
        return owlClass['@_rdf:about'];
      }
      // 模式4: 处理 unionOf - <owl:Class><owl:unionOf rdf:parseType="Collection">...</owl:unionOf></owl:Class>
      if (owlClass && owlClass['owl:unionOf']) {
        const unionOf = owlClass['owl:unionOf'];
        // unionOf 可能包含多个 owl:Class
        const classes = ensureArray(unionOf['owl:Class']);
        if (classes.length > 0 && classes[0]['@_rdf:about']) {
          // 返回第一个类作为代表（简化处理）
          return classes[0]['@_rdf:about'];
        }
      }
    }
  }
  return null;
}

/**
 * 统一化：确保节点为数组
 */
function ensureArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  return [val];
}

/**
 * XSD 类型到中文数据类型的映射
 */
function xsdToDataType(xsdIri) {
  if (!xsdIri) return '字符串';
  const map = {
    'http://www.w3.org/2001/XMLSchema#string': '字符串',
    'http://www.w3.org/2001/XMLSchema#integer': '数值',
    'http://www.w3.org/2001/XMLSchema#int': '数值',
    'http://www.w3.org/2001/XMLSchema#float': '数值',
    'http://www.w3.org/2001/XMLSchema#double': '数值',
    'http://www.w3.org/2001/XMLSchema#decimal': '数值',
    'http://www.w3.org/2001/XMLSchema#boolean': '布尔',
    'http://www.w3.org/2001/XMLSchema#dateTime': '日期',
    'http://www.w3.org/2001/XMLSchema#date': '日期',
  };
  return map[xsdIri] || '字符串';
}

/**
 * OWL 特征到中文的映射
 */
function extractCharacteristics(propNode) {
  const chars = [];
  const types = ensureArray(propNode['rdf:type']);
  for (const t of types) {
    const res = extractResource(t);
    if (!res) continue;
    if (res.endsWith('#FunctionalProperty')) chars.push('函数型');
    if (res.endsWith('#InverseFunctionalProperty')) chars.push('反函数型');
    if (res.endsWith('#SymmetricProperty')) chars.push('对称型');
    if (res.endsWith('#TransitiveProperty')) chars.push('传递型');
  }
  return chars;
}

/**
 * 智能图标分配
 */
function assignIcon(label) {
  const iconMap = {
    '员工': '👤', '人员': '👤', '用户': '👤', '客户': '🤝',
    '部门': '🏢', '组织': '🏢', '公司': '🏢', '机构': '🏢',
    '项目': '📋', '任务': '📋', '计划': '📋',
    '产品': '📦', '商品': '📦', '物品': '📦',
    '管理': '👔', '领导': '👔', '主管': '👔',
    '技术': '💻', '研发': '🔬', '科学': '🔬',
    '销售': '📊', '市场': '📢', '营销': '📢',
    '文件': '📄', '文档': '📄', '报告': '📄',
    '地点': '📍', '地址': '📍', '城市': '📍',
    '时间': '🕐', '日期': '🕐', '事件': '📅',
    '系统': '⚙️', '平台': '⚙️', '服务': '⚙️',
  };
  for (const [key, icon] of Object.entries(iconMap)) {
    if (label.includes(key)) return icon;
  }
  return '📌';
}

app.post('/api/import/owl', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '未上传文件' });

    const fileContent = req.file.buffer.toString('utf-8');

    // 自动检测格式：Turtle 以 @prefix 开头，RDF/XML 以 <?xml 或 <rdf:RDF 开头
    const isTurtle = /^\s*@prefix\s/m.test(fileContent);
    const isRdfXml = /^\s*(<\?xml|<rdf:RDF)/m.test(fileContent);

    if (isTurtle) {
      return handleTurtleImport(fileContent, res);
    } else if (isRdfXml) {
      return handleRdfXmlImport(fileContent, res);
    } else {
      return res.status(400).json({ error: '无法识别文件格式。支持 Turtle（.ttl）和 RDF/XML（.owl）两种格式。' });
    }
  } catch (err) {
    console.error('OWL 导入错误:', err);
    res.status(500).json({ error: `文件解析失败: ${err.message}` });
  }
});

// 导入预览 API - 解析文件但不导入，返回预览数据和冲突检测
app.post('/api/import/preview', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '未上传文件' });

    const fileContent = req.file.buffer.toString('utf-8');

    // 自动检测格式
    const isTurtle = /^\s*@prefix\s/m.test(fileContent);
    const isRdfXml = /^\s*(<\?xml|<rdf:RDF)/m.test(fileContent);

    if (isTurtle) {
      return handleTurtlePreview(fileContent, res);
    } else if (isRdfXml) {
      return handleRdfXmlPreview(fileContent, res);
    } else {
      return res.status(400).json({ error: '无法识别文件格式。支持 Turtle（.ttl）和 RDF/XML（.owl）两种格式。' });
    }
  } catch (err) {
    console.error('预览解析错误:', err);
    res.status(500).json({ error: `文件解析失败: ${err.message}` });
  }
});

// ============================================================
// Turtle 格式导入处理
// ============================================================
function handleTurtleImport(content, res) {
  const parser = new TurtleParser();
  const parsed = parser.parse(content);

  const newOntologyId = uuidv4();
  const iriToConceptId = {};
  const importedConcepts = [];
  const importedRelationships = [];
  const importedDataProperties = [];
  const importedInstances = [];

  // 1. 本体元信息
  let ontologyName = '导入的本体';
  let ontologyDesc = '';
  let ontologyNamespace = 'http://example.org/imported#';
  let ontologyPrefix = 'imp';

  if (parsed.ontology) {
    ontologyName = parsed.ontology.label || ontologyName;
    ontologyDesc = parsed.ontology.comment || '';
    if (parsed.ontology.iri) {
      ontologyNamespace = parsed.ontology.iri.endsWith('#')
        ? parsed.ontology.iri
        : parsed.ontology.iri + '#';
    }
  }

  // 从前缀中推断命名空间
  if (parsed.namespaces && parsed.namespaces.length > 0) {
    // 找到非标准前缀作为本体前缀
    const standardPrefixes = ['owl', 'rdf', 'rdfs', 'xsd', 'dc', 'dcterms', 'skos'];
    const customPrefix = parsed.namespaces.find(([prefix]) => !standardPrefixes.includes(prefix));
    if (customPrefix) {
      ontologyPrefix = customPrefix[0];
      ontologyNamespace = customPrefix[1];
    }
  }

  // 2. 导入概念（类）
  for (const cls of parsed.classes) {
    const conceptId = uuidv4();
    iriToConceptId[cls.iri] = conceptId;
    const localName = extractLocalName(cls.iri);
    const label = cls.label || localName;

    importedConcepts.push({
      id: conceptId,
      ontologyId: newOntologyId,
      name: localName,
      iri: cls.iri,
      label,
      comment: cls.comment || '',
      parentId: null,
      icon: assignIcon(label),
      createdAt: new Date().toISOString(),
      _subClassOfIris: cls.subClassOf || [],
    });
  }

  // 处理继承关系
  for (const concept of importedConcepts) {
    for (const parentIri of concept._subClassOfIris) {
      if (iriToConceptId[parentIri]) {
        concept.parentId = iriToConceptId[parentIri];
        break; // 只取第一个父概念（单继承）
      }
    }
    delete concept._subClassOfIris;
  }

  // 3. 导入关系属性
  for (const prop of parsed.objectProperties) {
    const localName = extractLocalName(prop.iri);
    const label = prop.label || localName;
    importedRelationships.push({
      id: uuidv4(),
      ontologyId: newOntologyId,
      name: label,
      iri: prop.iri,
      comment: prop.comment || '',
      domainIri: prop.domain,
      rangeIri: prop.range,
      domainId: null,
      rangeId: null,
      characteristics: [],
      createdAt: new Date().toISOString(),
    });
  }

  // 4. 导入数据属性
  for (const prop of parsed.datatypeProperties) {
    const localName = extractLocalName(prop.iri);
    const label = prop.label || localName;
    importedDataProperties.push({
      id: uuidv4(),
      ontologyId: newOntologyId,
      name: label,
      iri: prop.iri,
      comment: prop.comment || '',
      domainIri: prop.domain,
      domainId: null,
      dataType: xsdToDataType(prop.range),
      createdAt: new Date().toISOString(),
    });
  }

  // 5. 导入实例
  for (const ind of parsed.individuals) {
    const localName = extractLocalName(ind.iri);
    const label = ind.label || localName;

    // 将属性 IRI 转换为本地名称
    const properties = {};
    if (ind.properties) {
      for (const [propIri, values] of Object.entries(ind.properties)) {
        const propName = extractLocalName(propIri);
        if (propName && values.length > 0) {
          properties[propName] = values.length === 1 ? values[0] : values.join(', ');
        }
      }
    }

    importedInstances.push({
      id: uuidv4(),
      ontologyId: newOntologyId,
      conceptIri: ind.conceptIri,
      conceptId: null,
      name: label,
      iri: ind.iri,
      properties,
      createdAt: new Date().toISOString(),
    });
  }

  // 6. 映射 IRI 到 ID
  for (const rel of importedRelationships) {
    if (rel.domainIri && iriToConceptId[rel.domainIri]) rel.domainId = iriToConceptId[rel.domainIri];
    if (rel.rangeIri && iriToConceptId[rel.rangeIri]) rel.rangeId = iriToConceptId[rel.rangeIri];
    delete rel.domainIri;
    delete rel.rangeIri;
  }
  for (const dp of importedDataProperties) {
    if (dp.domainIri && iriToConceptId[dp.domainIri]) dp.domainId = iriToConceptId[dp.domainIri];
    delete dp.domainIri;
  }
  for (const inst of importedInstances) {
    if (inst.conceptIri && iriToConceptId[inst.conceptIri]) inst.conceptId = iriToConceptId[inst.conceptIri];
    delete inst.conceptIri;
  }

  // 7. 写入数据库（事务）
  const newOntology = {
    id: newOntologyId,
    name: ontologyName,
    prefix: ontologyPrefix,
    namespace: ontologyNamespace,
    description: ontologyDesc,
    version: '1.0.0',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const importTx = getDB().transaction(() => {
    getDB().prepare(`INSERT INTO ontologies (id, name, prefix, namespace, description, version, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      newOntology.id, newOntology.name, newOntology.prefix, newOntology.namespace,
      newOntology.description, newOntology.version, newOntology.createdAt, newOntology.updatedAt
    );

    const insertConcept = getDB().prepare(`INSERT INTO concepts (id, ontology_id, name, iri, label, comment, parent_id, icon, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const c of importedConcepts) {
      insertConcept.run(c.id, c.ontologyId, c.name, c.iri, c.label, c.comment, c.parentId, c.icon, c.createdAt);
    }

    const insertRel = getDB().prepare(`INSERT INTO relationships (id, ontology_id, name, iri, comment, domain_id, range_id, characteristics, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const r of importedRelationships) {
      insertRel.run(r.id, r.ontologyId, r.name, r.iri, r.comment, r.domainId, r.rangeId, JSON.stringify(r.characteristics), r.createdAt);
    }

    const insertDP = getDB().prepare(`INSERT INTO data_properties (id, ontology_id, name, iri, comment, domain_id, data_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const d of importedDataProperties) {
      insertDP.run(d.id, d.ontologyId, d.name, d.iri, d.comment, d.domainId, d.dataType, d.createdAt);
    }

    const insertInst = getDB().prepare(`INSERT INTO instances (id, ontology_id, concept_id, name, iri, properties, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const i of importedInstances) {
      insertInst.run(i.id, i.ontologyId, i.conceptId, i.name, i.iri, JSON.stringify(i.properties), i.createdAt);
    }
  });
  importTx();

  res.json({
    success: true,
    message: `Turtle 格式本体导入成功`,
    ontology: newOntology,
    statistics: {
      concepts: importedConcepts.length,
      relationships: importedRelationships.length,
      dataProperties: importedDataProperties.length,
      instances: importedInstances.length,
    },
  });
}

// ============================================================
// RDF/XML 格式导入处理
// ============================================================
function handleRdfXmlImport(content, res) {
  try {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      isArray: (name) => {
        return ['owl:Class', 'owl:ObjectProperty', 'owl:DatatypeProperty',
                'owl:NamedIndividual', 'rdf:type', 'rdfs:subClassOf',
                'rdfs:label', 'rdfs:comment'].includes(name);
      },
    });

    const parsed = parser.parse(content);
    const rdfRoot = parsed['rdf:RDF'];
    if (!rdfRoot) return res.status(400).json({ error: '无效的 OWL 文件：缺少 rdf:RDF 根节点' });

    const newOntologyId = uuidv4();
    const iriToConceptId = {};
    const iriToRelId = {};
    const importedConcepts = [];
    const importedRelationships = [];
    const importedDataProperties = [];
    const importedInstances = [];
    const importedAxioms = [];

    // 1. 解析 Ontology 元信息
    const ontNode = rdfRoot['owl:Ontology'];
    let ontologyName = '导入的本体';
    let ontologyDesc = '';
    let ontologyNamespace = 'http://example.org/imported#';
    let ontologyPrefix = 'imp';

    if (ontNode) {
      const ontAbout = ontNode['@_rdf:about'] || '';
      if (ontAbout) ontologyNamespace = ontAbout.endsWith('#') ? ontAbout : ontAbout + '#';
      const labels = ensureArray(ontNode['rdfs:label']);
      if (labels.length > 0) ontologyName = extractLabel(labels[0]) || ontologyName;
      const comments = ensureArray(ontNode['rdfs:comment']);
      if (comments.length > 0) ontologyDesc = extractComment(comments[0]);
    }

    // 2. 解析 owl:Class
    const classes = ensureArray(rdfRoot['owl:Class']);
    for (const cls of classes) {
      const rawIri = cls['@_rdf:about'];
      if (!rawIri) continue;
      const iri = resolveIri(rawIri, ontologyNamespace);

      const localName = extractLocalName(iri);
      const labels = ensureArray(cls['rdfs:label']);
      const comments = ensureArray(cls['rdfs:comment']);
      const label = labels.length > 0 ? extractLabel(labels[0]) : localName;
      const comment = comments.length > 0 ? extractComment(comments[0]) : '';

      const conceptId = uuidv4();
      iriToConceptId[iri] = conceptId;
      // 同时保存原始 IRI 用于查找
      if (rawIri !== iri) {
        iriToConceptId[rawIri] = conceptId;
      }

      importedConcepts.push({
        id: conceptId,
        ontologyId: newOntologyId,
        name: localName,
        iri,
        label: label || localName,
        comment,
        parentId: null, // 后续处理
        icon: assignIcon(label || localName),
        createdAt: new Date().toISOString(),
        _subClassOf: cls['rdfs:subClassOf'], // 暂存
      });

      // 解析公理：equivalentClass 和 disjointWith
      const equivalentClasses = ensureArray(cls['owl:equivalentClass']);
      for (const eq of equivalentClasses) {
        const rawTargetIri = extractResource(eq);
        if (rawTargetIri) {
          const targetIri = resolveIri(rawTargetIri, ontologyNamespace);
          importedAxioms.push({
            id: uuidv4(),
            ontologyId: newOntologyId,
            axiomType: 'equivalentClass',
            subjectIri: iri,
            objectIri: targetIri,
            createdAt: new Date().toISOString(),
          });
        }
      }

      const disjointClasses = ensureArray(cls['owl:disjointWith']);
      for (const dj of disjointClasses) {
        const rawTargetIri = extractResource(dj);
        if (rawTargetIri) {
          const targetIri = resolveIri(rawTargetIri, ontologyNamespace);
          importedAxioms.push({
            id: uuidv4(),
            ontologyId: newOntologyId,
            axiomType: 'disjointWith',
            subjectIri: iri,
            objectIri: targetIri,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    // 处理继承关系和约束
    const conceptRestrictions = {}; // conceptId -> [{ propertyIri, constraintType, targetIri, cardinality }]
    for (const concept of importedConcepts) {
      if (concept._subClassOf) {
        const subClassNodes = ensureArray(concept._subClassOf);
        for (const sc of subClassNodes) {
          // 1. 简单继承关系
          const rawParentIri = extractResource(sc);
          const parentIri = rawParentIri ? resolveIri(rawParentIri, ontologyNamespace) : null;
          if (parentIri && iriToConceptId[parentIri]) {
            concept.parentId = iriToConceptId[parentIri];
          }

          // 2. 解析 owl:Restriction
          if (sc['owl:Restriction']) {
            const restrictions = ensureArray(sc['owl:Restriction']);
            for (const restriction of restrictions) {
              const rawPropertyIri = extractResource(restriction['owl:onProperty']);
              if (!rawPropertyIri) continue;
              const propertyIri = resolveIri(rawPropertyIri, ontologyNamespace);

              const constraint = {
                propertyIri,
                constraintType: null,
                targetIri: null,
                cardinality: null,
              };

              // 解析约束类型
              if (restriction['owl:someValuesFrom']) {
                constraint.constraintType = 'someValuesFrom';
                const rawTarget = extractResource(restriction['owl:someValuesFrom']);
                constraint.targetIri = rawTarget ? resolveIri(rawTarget, ontologyNamespace) : null;
              } else if (restriction['owl:allValuesFrom']) {
                constraint.constraintType = 'allValuesFrom';
                const rawTarget = extractResource(restriction['owl:allValuesFrom']);
                constraint.targetIri = rawTarget ? resolveIri(rawTarget, ontologyNamespace) : null;
              } else if (restriction['owl:hasValue']) {
                constraint.constraintType = 'hasValue';
                const rawTarget = extractResource(restriction['owl:hasValue']);
                constraint.targetIri = rawTarget ? resolveIri(rawTarget, ontologyNamespace) : null;
              } else if (restriction['owl:minCardinality'] !== undefined) {
                constraint.constraintType = 'minCardinality';
                constraint.cardinality = parseInt(restriction['owl:minCardinality']['#text'] || restriction['owl:minCardinality']);
              } else if (restriction['owl:maxCardinality'] !== undefined) {
                constraint.constraintType = 'maxCardinality';
                constraint.cardinality = parseInt(restriction['owl:maxCardinality']['#text'] || restriction['owl:maxCardinality']);
              } else if (restriction['owl:cardinality'] !== undefined) {
                constraint.constraintType = 'cardinality';
                constraint.cardinality = parseInt(restriction['owl:cardinality']['#text'] || restriction['owl:cardinality']);
              }

              if (constraint.constraintType) {
                if (!conceptRestrictions[concept.id]) {
                  conceptRestrictions[concept.id] = [];
                }
                conceptRestrictions[concept.id].push(constraint);
              }
            }
          }
        }
      }
      delete concept._subClassOf;
    }

    // 3. 解析 owl:ObjectProperty
    const objProps = ensureArray(rdfRoot['owl:ObjectProperty']);
    for (const prop of objProps) {
      const rawIri = prop['@_rdf:about'];
      if (!rawIri) continue;
      const iri = resolveIri(rawIri, ontologyNamespace);

      const localName = extractLocalName(iri);
      const labels = ensureArray(prop['rdfs:label']);
      const comments = ensureArray(prop['rdfs:comment']);
      const label = labels.length > 0 ? extractLabel(labels[0]) : localName;
      const comment = comments.length > 0 ? extractComment(comments[0]) : '';

      const rawDomainIri = extractResource(prop['rdfs:domain']);
      const rawRangeIri = extractResource(prop['rdfs:range']);
      const domainIri = rawDomainIri ? resolveIri(rawDomainIri, ontologyNamespace) : null;
      const rangeIri = rawRangeIri ? resolveIri(rawRangeIri, ontologyNamespace) : null;
      const chars = extractCharacteristics(prop);
      const rawSubPropertyIri = extractResource(prop['rdfs:subPropertyOf']);
      const subPropertyIri = rawSubPropertyIri ? resolveIri(rawSubPropertyIri, ontologyNamespace) : null;

      const relId = uuidv4();
      iriToRelId[iri] = relId;
      if (rawIri !== iri) {
        iriToRelId[rawIri] = relId;
      }

      importedRelationships.push({
        id: relId,
        ontologyId: newOntologyId,
        name: label || localName,
        iri,
        comment,
        domainIri,
        rangeIri,
        domainId: null, // 后续映射
        rangeId: null,
        characteristics: chars,
        subPropertyIri: subPropertyIri || null,
        subPropertyId: null, // 后续映射
        createdAt: new Date().toISOString(),
      });

      // 解析公理：inverseOf
      const inverseProps = ensureArray(prop['owl:inverseOf']);
      for (const inv of inverseProps) {
        const rawTargetIri = extractResource(inv);
        if (rawTargetIri) {
          const targetIri = resolveIri(rawTargetIri, ontologyNamespace);
          importedAxioms.push({
            id: uuidv4(),
            ontologyId: newOntologyId,
            axiomType: 'inverseOf',
            subjectIri: iri,
            objectIri: targetIri,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    // 4. 解析 owl:DatatypeProperty
    const dtProps = ensureArray(rdfRoot['owl:DatatypeProperty']);
    for (const prop of dtProps) {
      const rawIri = prop['@_rdf:about'];
      if (!rawIri) continue;
      const iri = resolveIri(rawIri, ontologyNamespace);

      const localName = extractLocalName(iri);
      const labels = ensureArray(prop['rdfs:label']);
      const comments = ensureArray(prop['rdfs:comment']);
      const label = labels.length > 0 ? extractLabel(labels[0]) : localName;
      const comment = comments.length > 0 ? extractComment(comments[0]) : '';

      const rawDomainIri = extractResource(prop['rdfs:domain']);
      const rawRangeIri = extractResource(prop['rdfs:range']);
      const domainIri = rawDomainIri ? resolveIri(rawDomainIri, ontologyNamespace) : null;
      const rangeIri = rawRangeIri ? resolveIri(rawRangeIri, ontologyNamespace) : null;
      const dataType = xsdToDataType(rangeIri);

      importedDataProperties.push({
        id: uuidv4(),
        ontologyId: newOntologyId,
        name: label || localName,
        iri,
        comment,
        domainIri,
        domainId: null,
        dataType,
        createdAt: new Date().toISOString(),
      });
    }

    // 5. 解析 owl:NamedIndividual
    const individuals = ensureArray(rdfRoot['owl:NamedIndividual']);
    for (const ind of individuals) {
      const rawIri = ind['@_rdf:about'];
      if (!rawIri) continue;
      const iri = resolveIri(rawIri, ontologyNamespace);

      const localName = extractLocalName(iri);
      const labels = ensureArray(ind['rdfs:label']);
      const label = labels.length > 0 ? extractLabel(labels[0]) : localName;

      // 获取类型（所属概念）
      const types = ensureArray(ind['rdf:type']);
      let conceptIri = null;
      for (const t of types) {
        const rawRes = extractResource(t);
        const res = rawRes ? resolveIri(rawRes, ontologyNamespace) : null;
        if (res && iriToConceptId[res]) {
          conceptIri = res;
          break;
        }
      }

      // 提取自定义属性值
      const properties = {};
      for (const [key, val] of Object.entries(ind)) {
        if (key.startsWith('@_') || key === 'rdf:type' || key === 'rdfs:label' || key === 'rdfs:comment') continue;
        const propName = extractLocalName(key);
        if (propName) {
          properties[propName] = typeof val === 'object' ? (val['#text'] || JSON.stringify(val)) : String(val);
        }
      }

      importedInstances.push({
        id: uuidv4(),
        ontologyId: newOntologyId,
        conceptIri,
        conceptId: null,
        name: label || localName,
        iri,
        properties,
        createdAt: new Date().toISOString(),
      });
    }

    // 6. 解析 IRI 引用关系（关系属性和数据属性的 domain/range 映射）
    for (const rel of importedRelationships) {
      if (rel.domainIri && iriToConceptId[rel.domainIri]) {
        rel.domainId = iriToConceptId[rel.domainIri];
      }
      if (rel.rangeIri && iriToConceptId[rel.rangeIri]) {
        rel.rangeId = iriToConceptId[rel.rangeIri];
      }
      // subPropertyOf 映射：subPropertyIri → subPropertyId
      if (rel.subPropertyIri) {
        const parentRel = importedRelationships.find(r => r.iri === rel.subPropertyIri);
        if (parentRel) {
          rel.subPropertyId = parentRel.id;
        }
      }
      delete rel.domainIri;
      delete rel.rangeIri;
      delete rel.subPropertyIri;
    }

    for (const dp of importedDataProperties) {
      if (dp.domainIri && iriToConceptId[dp.domainIri]) {
        dp.domainId = iriToConceptId[dp.domainIri];
      }
      delete dp.domainIri;
    }

    for (const inst of importedInstances) {
      if (inst.conceptIri && iriToConceptId[inst.conceptIri]) {
        inst.conceptId = iriToConceptId[inst.conceptIri];
      }
      delete inst.conceptIri;
    }

    // 6.5 将 owl:Restriction 转换为关系条目
    // 对于通过 Restriction 定义属性使用方式的本体（如 pizza.owl），
    // 需要为每个 Restriction 创建新的关系条目，将类（domain）连接到目标概念（range）

    // 构建 propertyIri -> ObjectProperty 的映射（用于获取属性名称和 IRI）
    const propertyIriToRel = {};
    importedRelationships.forEach(r => { propertyIriToRel[r.iri] = r; });
    const propertyIriToDP = {};
    importedDataProperties.forEach(d => { propertyIriToDP[d.iri] = d; });

    // 为每个概念的约束创建新的关系条目
    // 改进：为每个 Restriction 创建独立的关系条目，不再聚合（避免丢失多个 someValuesFrom）
    const restrictionBasedRels = [];
    for (const [conceptId, restrictions] of Object.entries(conceptRestrictions)) {
      // 为每个约束创建独立的关系条目
      for (const restriction of restrictions) {
        const { propertyIri, constraintType, targetIri, cardinality } = restriction;

        // 查找对应的 ObjectProperty
        const baseRel = propertyIriToRel[propertyIri];
        if (!baseRel) continue;

        // 构建约束对象
        const constraints = { required: false, minCardinality: 0, maxCardinality: -1 };

        if (constraintType === 'minCardinality' && cardinality > 0) {
          constraints.required = true;
          constraints.minCardinality = cardinality;
        } else if (constraintType === 'maxCardinality') {
          constraints.maxCardinality = cardinality;
        } else if (constraintType === 'cardinality') {
          constraints.minCardinality = cardinality;
          constraints.maxCardinality = cardinality;
          if (cardinality > 0) constraints.required = true;
        } else if (constraintType === 'allValuesFrom' && targetIri) {
          constraints.allValuesFrom = targetIri;
        } else if (constraintType === 'someValuesFrom' && targetIri) {
          constraints.someValuesFrom = targetIri;
          constraints.required = true;
          constraints.minCardinality = 1;
        } else if (constraintType === 'hasValue' && targetIri) {
          constraints.hasValue = targetIri;
        }

        // 映射 targetIri 到 rangeId
        let rangeId = null;
        if (targetIri && iriToConceptId[targetIri]) {
          rangeId = iriToConceptId[targetIri];
        }

        // 创建新的关系条目
        const newRel = {
          id: uuidv4(),
          ontologyId: newOntologyId,
          name: baseRel.name,
          iri: baseRel.iri,
          comment: baseRel.comment,
          domainIri: null,
          rangeIri: null,
          domainId: conceptId,
          rangeId: rangeId,
          characteristics: baseRel.characteristics || [],
          constraints: constraints,
          createdAt: new Date().toISOString(),
        };
        restrictionBasedRels.push(newRel);
      }
    }

    // 将基于 Restriction 的关系添加到导入列表
    importedRelationships.push(...restrictionBasedRels);

    // 7. 写入数据库（事务）
    const newOntology = {
      id: newOntologyId,
      name: ontologyName,
      prefix: ontologyPrefix,
      namespace: ontologyNamespace,
      description: ontologyDesc,
      version: '1.0.0',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    let axiomCount = 0;
    const importTx = getDB().transaction(() => {
      getDB().prepare(`INSERT INTO ontologies (id, name, prefix, namespace, description, version, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
        newOntology.id, newOntology.name, newOntology.prefix, newOntology.namespace,
        newOntology.description, newOntology.version, newOntology.createdAt, newOntology.updatedAt
      );

      const insertConcept = getDB().prepare(`INSERT INTO concepts (id, ontology_id, name, iri, label, comment, parent_id, icon, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const c of importedConcepts) {
        insertConcept.run(c.id, c.ontologyId, c.name, c.iri, c.label, c.comment, c.parentId, c.icon, c.createdAt);
      }

      const insertRel = getDB().prepare(`INSERT INTO relationships (id, ontology_id, name, iri, comment, domain_id, range_id, characteristics, constraints, sub_property_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const r of importedRelationships) {
        insertRel.run(r.id, r.ontologyId, r.name, r.iri, r.comment, r.domainId, r.rangeId, JSON.stringify(r.characteristics), JSON.stringify(r.constraints || {}), r.subPropertyId || null, r.createdAt);
      }

      const insertDP = getDB().prepare(`INSERT INTO data_properties (id, ontology_id, name, iri, comment, domain_id, data_type, constraints, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const d of importedDataProperties) {
        insertDP.run(d.id, d.ontologyId, d.name, d.iri, d.comment, d.domainId, d.dataType, JSON.stringify(d.constraints || {}), d.createdAt);
      }

      const insertInst = getDB().prepare(`INSERT INTO instances (id, ontology_id, concept_id, name, iri, properties, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`);
      for (const i of importedInstances) {
        insertInst.run(i.id, i.ontologyId, i.conceptId, i.name, i.iri, JSON.stringify(i.properties), i.createdAt);
      }

      // 插入公理（将 IRI 映射到实际 ID）
      const insertAxiom = getDB().prepare(`INSERT INTO axioms (id, ontology_id, axiom_type, subject_id, object_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`);
      for (const axiom of importedAxioms) {
        let subjectId = null;
        let objectId = null;

        if (axiom.axiomType === 'inverseOf') {
          subjectId = iriToRelId[axiom.subjectIri];
          objectId = iriToRelId[axiom.objectIri];
        } else {
          subjectId = iriToConceptId[axiom.subjectIri];
          objectId = iriToConceptId[axiom.objectIri];
        }

        if (subjectId && objectId) {
          insertAxiom.run(axiom.id, axiom.ontologyId, axiom.axiomType, subjectId, objectId, axiom.createdAt);
          axiomCount++;
        }
      }
    });
    importTx();

    res.json({
      success: true,
      message: 'RDF/XML 格式本体导入成功',
      ontology: newOntology,
      statistics: {
        concepts: importedConcepts.length,
        relationships: importedRelationships.length,
        dataProperties: importedDataProperties.length,
        instances: importedInstances.length,
        axioms: axiomCount,
      },
    });
  } catch (err) {
    console.error('RDF/XML 导入错误:', err);
    res.status(500).json({ error: `RDF/XML 文件解析失败: ${err.message}` });
  }
}

// ============================================================
// RDF/XML 格式导入预览
// ============================================================
function handleRdfXmlPreview(content, res) {
  try {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      isArray: (name) => {
        return ['owl:Class', 'owl:ObjectProperty', 'owl:DatatypeProperty',
                'owl:NamedIndividual', 'rdf:type', 'rdfs:subClassOf',
                'rdfs:label', 'rdfs:comment'].includes(name);
      },
    });

    const parsed = parser.parse(content);
    const rdfRoot = parsed['rdf:RDF'];
    if (!rdfRoot) return res.status(400).json({ error: '无效的 OWL 文件：缺少 rdf:RDF 根节点' });

    // 1. 解析本体元信息
    const ontNode = rdfRoot['owl:Ontology'];
    let ontologyName = '导入的本体';
    let ontologyNamespace = 'http://example.org/imported#';

    if (ontNode) {
      const ontAbout = ontNode['@_rdf:about'] || '';
      if (ontAbout) ontologyNamespace = ontAbout.endsWith('#') ? ontAbout : ontAbout + '#';
      const labels = ensureArray(ontNode['rdfs:label']);
      if (labels.length > 0) ontologyName = extractLabel(labels[0]) || ontologyName;
    }

    // 2. 统计元素数量
    const classes = ensureArray(rdfRoot['owl:Class']);
    const objProps = ensureArray(rdfRoot['owl:ObjectProperty']);
    const dtProps = ensureArray(rdfRoot['owl:DatatypeProperty']);
    const individuals = ensureArray(rdfRoot['owl:NamedIndividual']);

    // 3. 提取前10个概念用于预览
    const previewConcepts = [];
    for (const cls of classes.slice(0, 10)) {
      const rawIri = cls['@_rdf:about'];
      if (!rawIri) continue;
      const iri = resolveIri(rawIri, ontologyNamespace);
      const localName = extractLocalName(iri);
      const labels = ensureArray(cls['rdfs:label']);
      const label = labels.length > 0 ? extractLabel(labels[0]) : localName;

      // 查找父概念
      let parentName = null;
      const subClassOf = cls['rdfs:subClassOf'];
      if (subClassOf) {
        const subClassNodes = ensureArray(subClassOf);
        for (const sc of subClassNodes) {
          const rawParentIri = extractResource(sc);
          if (rawParentIri) {
            parentName = extractLocalName(resolveIri(rawParentIri, ontologyNamespace));
            break;
          }
        }
      }

      previewConcepts.push({
        name: label || localName,
        iri,
        parent: parentName,
      });
    }

    // 4. 提取前10个关系属性用于预览
    const previewRelationships = [];
    for (const prop of objProps.slice(0, 10)) {
      const rawIri = prop['@_rdf:about'];
      if (!rawIri) continue;
      const iri = resolveIri(rawIri, ontologyNamespace);
      const localName = extractLocalName(iri);
      const labels = ensureArray(prop['rdfs:label']);
      const label = labels.length > 0 ? extractLabel(labels[0]) : localName;

      const rawDomainIri = extractResource(prop['rdfs:domain']);
      const rawRangeIri = extractResource(prop['rdfs:range']);
      const domain = rawDomainIri ? extractLocalName(resolveIri(rawDomainIri, ontologyNamespace)) : null;
      const range = rawRangeIri ? extractLocalName(resolveIri(rawRangeIri, ontologyNamespace)) : null;

      previewRelationships.push({
        name: label || localName,
        domain,
        range,
      });
    }

    // 5. 冲突检测
    const conflicts = [];

    // 检查命名空间冲突
    const existingOntologies = getDB().prepare('SELECT id, name, namespace FROM ontologies').all();
    const namespaceConflict = existingOntologies.find(o => o.namespace === ontologyNamespace);
    if (namespaceConflict) {
      conflicts.push({
        type: 'namespace',
        severity: 'warning',
        message: `命名空间与现有本体 "${namespaceConflict.name}" 相同`,
      });
    }

    // 检查名称冲突
    const nameConflict = existingOntologies.find(o => o.name === ontologyName);
    if (nameConflict) {
      conflicts.push({
        type: 'name',
        severity: 'warning',
        message: `本体名称 "${ontologyName}" 已存在`,
      });
    }

    // 检查概念名称冲突（在当前本体中）
    if (existingOntologies.length > 0) {
      const currentOntologyId = existingOntologies[0].id;
      const existingConcepts = getDB().prepare('SELECT name FROM concepts WHERE ontology_id = ?').all(currentOntologyId);
      const existingConceptNames = new Set(existingConcepts.map(c => c.name));

      const conflictingConcepts = classes
        .slice(0, 20)
        .filter(cls => {
          const rawIri = cls['@_rdf:about'];
          if (!rawIri) return false;
          const iri = resolveIri(rawIri, ontologyNamespace);
          const localName = extractLocalName(iri);
          const labels = ensureArray(cls['rdfs:label']);
          const label = labels.length > 0 ? extractLabel(labels[0]) : localName;
          return existingConceptNames.has(label || localName);
        })
        .slice(0, 3);

      if (conflictingConcepts.length > 0) {
        conflicts.push({
          type: 'concept',
          severity: 'info',
          message: `部分概念名称已存在（如 ${extractLocalName(resolveIri(conflictingConcepts[0]['@_rdf:about'], ontologyNamespace))}）`,
        });
      }
    }

    res.json({
      format: 'owl/xml',
      namespace: ontologyNamespace,
      preview: {
        concepts: previewConcepts,
        relationships: previewRelationships,
      },
      conflicts,
      statistics: {
        concepts: classes.length,
        relationships: objProps.length,
        dataProperties: dtProps.length,
        instances: individuals.length,
      },
    });
  } catch (err) {
    console.error('RDF/XML 预览错误:', err);
    res.status(500).json({ error: `RDF/XML 文件解析失败: ${err.message}` });
  }
}

// ============================================================
// Turtle 格式导入预览
// ============================================================
function handleTurtlePreview(content, res) {
  try {
    const parser = new TurtleParser();
    const parsed = parser.parse(content);

    // 1. 本体元信息
    let ontologyName = '导入的本体';
    let ontologyNamespace = 'http://example.org/imported#';

    if (parsed.ontology) {
      ontologyName = parsed.ontology.label || ontologyName;
      if (parsed.ontology.iri) {
        ontologyNamespace = parsed.ontology.iri.endsWith('#')
          ? parsed.ontology.iri
          : parsed.ontology.iri + '#';
      }
    }

    // 2. 统计元素数量
    const classes = parsed.classes || [];
    const objProps = parsed.objectProperties || [];
    const dtProps = parsed.dataProperties || [];
    const individuals = parsed.individuals || [];

    // 3. 提取前10个概念用于预览
    const previewConcepts = classes.slice(0, 10).map(cls => ({
      name: cls.label || cls.localName,
      iri: cls.iri,
      parent: cls.parentLocalName || null,
    }));

    // 4. 提取前10个关系属性用于预览
    const previewRelationships = objProps.slice(0, 10).map(prop => ({
      name: prop.label || prop.localName,
      domain: prop.domainLocalName || null,
      range: prop.rangeLocalName || null,
    }));

    // 5. 冲突检测
    const conflicts = [];

    const existingOntologies = getDB().prepare('SELECT id, name, namespace FROM ontologies').all();
    const namespaceConflict = existingOntologies.find(o => o.namespace === ontologyNamespace);
    if (namespaceConflict) {
      conflicts.push({
        type: 'namespace',
        severity: 'warning',
        message: `命名空间与现有本体 "${namespaceConflict.name}" 相同`,
      });
    }

    const nameConflict = existingOntologies.find(o => o.name === ontologyName);
    if (nameConflict) {
      conflicts.push({
        type: 'name',
        severity: 'warning',
        message: `本体名称 "${ontologyName}" 已存在`,
      });
    }

    res.json({
      format: 'turtle',
      namespace: ontologyNamespace,
      preview: {
        concepts: previewConcepts,
        relationships: previewRelationships,
      },
      conflicts,
      statistics: {
        concepts: classes.length,
        relationships: objProps.length,
        dataProperties: dtProps.length,
        instances: individuals.length,
      },
    });
  } catch (err) {
    console.error('Turtle 预览错误:', err);
    res.status(500).json({ error: `Turtle 文件解析失败: ${err.message}` });
  }
}

// ============================================================
// 推理预测引擎 — Pellet (via Python 微服务) + 本地 fallback
// ============================================================

const PELLET_SERVICE_URL = process.env.PELLET_SERVICE_URL || 'http://localhost:3002';

// 辅助函数：将本体数据构建为 RDF/XML
function buildRdfXml(ontologyId) {
  const ontologyRow = getDB().prepare('SELECT * FROM ontologies WHERE id = ?').get(ontologyId);
  if (!ontologyRow) return null;
  const ontology = rowToOntology(ontologyRow);

  const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
  const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
  const dataProperties = getDB().prepare('SELECT * FROM data_properties WHERE ontology_id = ?').all(ontologyId).map(rowToDataProperty);
  const instances = getDB().prepare('SELECT * FROM instances WHERE ontology_id = ?').all(ontologyId).map(rowToInstance);
  const conceptMap = {};
  concepts.forEach(c => { conceptMap[c.id] = c; });

  const ns = ontology.namespace || `http://example.org/${ontology.prefix || 'onto'}#`;
  // prefix 必须是非空合法 XML NCName，否则用默认值
  const prefix = (ontology.prefix && /^[a-zA-Z_][a-zA-Z0-9_.-]*$/.test(ontology.prefix)) ? ontology.prefix : 'onto';

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"\n`;
  xml += `         xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#"\n`;
  xml += `         xmlns:owl="http://www.w3.org/2002/07/owl#"\n`;
  xml += `         xmlns:xsd="http://www.w3.org/2001/XMLSchema#"\n`;
  xml += `         xmlns:${prefix}="${ns}">\n\n`;

  // Ontology declaration
  xml += `  <owl:Ontology rdf:about="${ns}">\n`;
  xml += `    <rdfs:label xml:lang="zh">${escXml(ontology.name)}</rdfs:label>\n`;
  if (ontology.description) {
    xml += `    <rdfs:comment xml:lang="zh">${escXml(ontology.description)}</rdfs:comment>\n`;
  }
  xml += `  </owl:Ontology>\n\n`;

  // Classes with owl:Restriction
  for (const c of concepts) {
    const iri = `${ns}concept/${c.id}`;
    xml += `  <owl:Class rdf:about="${iri}">\n`;
    if (c.parentId && conceptMap[c.parentId]) {
      const parent = conceptMap[c.parentId];
      const parentIri = `${ns}concept/${parent.id}`;
      xml += `    <rdfs:subClassOf rdf:resource="${parentIri}"/>\n`;
    }

    // 生成该概念的 owl:Restriction（关系属性）
    const rels = relationships.filter(r => r.domainId === c.id);
    for (const rel of rels) {
      const relIri = `${ns}rel/${rel.id}`;
      const constraints = rel.constraints || {};
      const minCard = constraints.minCardinality || 0;
      const maxCard = constraints.maxCardinality; // -1 或 undefined 表示无限制

      // owl:minCardinality
      if (minCard > 0) {
        xml += `    <rdfs:subClassOf>\n`;
        xml += `      <owl:Restriction>\n`;
        xml += `        <owl:onProperty rdf:resource="${relIri}"/>\n`;
        xml += `        <owl:minCardinality rdf:datatype="http://www.w3.org/2001/XMLSchema#nonNegativeInteger">${minCard}</owl:minCardinality>\n`;
        xml += `      </owl:Restriction>\n`;
        xml += `    </rdfs:subClassOf>\n`;
      }

      // owl:maxCardinality
      if (maxCard !== undefined && maxCard >= 0) {
        xml += `    <rdfs:subClassOf>\n`;
        xml += `      <owl:Restriction>\n`;
        xml += `        <owl:onProperty rdf:resource="${relIri}"/>\n`;
        xml += `        <owl:maxCardinality rdf:datatype="http://www.w3.org/2001/XMLSchema#nonNegativeInteger">${maxCard}</owl:maxCardinality>\n`;
        xml += `      </owl:Restriction>\n`;
        xml += `    </rdfs:subClassOf>\n`;
      }

      // owl:allValuesFrom（值域约束）
      if (rel.rangeId && conceptMap[rel.rangeId]) {
        const rangeIri = `${ns}concept/${conceptMap[rel.rangeId].id}`;
        xml += `    <rdfs:subClassOf>\n`;
        xml += `      <owl:Restriction>\n`;
        xml += `        <owl:onProperty rdf:resource="${relIri}"/>\n`;
        xml += `        <owl:allValuesFrom rdf:resource="${rangeIri}"/>\n`;
        xml += `      </owl:Restriction>\n`;
        xml += `    </rdfs:subClassOf>\n`;
      }
    }

    // 生成该概念的 owl:Restriction（数据属性）
    const dps = dataProperties.filter(d => d.domainId === c.id);
    for (const dp of dps) {
      const dpIri = `${ns}dp/${dp.id}`;
      const constraints = dp.constraints || {};
      const minCard = constraints.minCardinality || 0;

      // owl:minCardinality（必填属性）
      if (minCard > 0) {
        xml += `    <rdfs:subClassOf>\n`;
        xml += `      <owl:Restriction>\n`;
        xml += `        <owl:onProperty rdf:resource="${dpIri}"/>\n`;
        xml += `        <owl:minCardinality rdf:datatype="http://www.w3.org/2001/XMLSchema#nonNegativeInteger">${minCard}</owl:minCardinality>\n`;
        xml += `      </owl:Restriction>\n`;
        xml += `    </rdfs:subClassOf>\n`;
      }
    }

    if (c.label) xml += `    <rdfs:label xml:lang="zh">${escXml(c.label)}</rdfs:label>\n`;
    if (c.comment) xml += `    <rdfs:comment xml:lang="zh">${escXml(c.comment)}</rdfs:comment>\n`;
    xml += `  </owl:Class>\n\n`;
  }

  // Object Properties
  for (const r of relationships) {
    const propIri = `${ns}rel/${r.id}`;
    xml += `  <owl:ObjectProperty rdf:about="${propIri}">\n`;
    if (r.label) xml += `    <rdfs:label xml:lang="zh">${escXml(r.label)}</rdfs:label>\n`;
    if (r.domainId && conceptMap[r.domainId]) {
      xml += `    <rdfs:domain rdf:resource="${ns}concept/${conceptMap[r.domainId].id}"/>\n`;
    }
    if (r.rangeId && conceptMap[r.rangeId]) {
      xml += `    <rdfs:range rdf:resource="${ns}concept/${conceptMap[r.rangeId].id}"/>\n`;
    }
    if (r.inverseOf) xml += `    <owl:inverseOf rdf:resource="${ns}${escXml(r.inverseOf)}"/>\n`;
    if (r.characteristics) {
      if (r.characteristics.includes('transitive')) xml += `    <rdf:type rdf:resource="http://www.w3.org/2002/07/owl#TransitiveProperty"/>\n`;
      if (r.characteristics.includes('symmetric')) xml += `    <rdf:type rdf:resource="http://www.w3.org/2002/07/owl#SymmetricProperty"/>\n`;
      if (r.characteristics.includes('functional')) xml += `    <rdf:type rdf:resource="http://www.w3.org/2002/07/owl#FunctionalProperty"/>\n`;
    }
    xml += `  </owl:ObjectProperty>\n\n`;
  }

  // Data Properties
  for (const d of dataProperties) {
    const dpIri = `${ns}dp/${d.id}`;
    xml += `  <owl:DatatypeProperty rdf:about="${dpIri}">\n`;
    if (d.label) xml += `    <rdfs:label xml:lang="zh">${escXml(d.label)}</rdfs:label>\n`;
    if (d.domainId && conceptMap[d.domainId]) {
      xml += `    <rdfs:domain rdf:resource="${ns}concept/${conceptMap[d.domainId].id}"/>\n`;
    }
    if (d.rangeType) {
      const xsdType = d.rangeType === 'number' ? 'integer' : d.rangeType === 'string' ? 'string' : d.rangeType === 'boolean' ? 'boolean' : d.rangeType;
      xml += `    <rdfs:range rdf:resource="http://www.w3.org/2001/XMLSchema#${xsdType}"/>\n`;
    }
    xml += `  </owl:DatatypeProperty>\n\n`;
  }

  // Individuals
  for (const inst of instances) {
    const concept = conceptMap[inst.conceptId];
    if (concept) {
      const instIri = `${ns}inst/${inst.id}`;
      const classIri = `${ns}concept/${concept.id}`;
      xml += `  <owl:NamedIndividual rdf:about="${instIri}">\n`;
      xml += `    <rdf:type rdf:resource="${classIri}"/>\n`;
      if (inst.label) xml += `    <rdfs:label xml:lang="zh">${escXml(inst.label)}</rdfs:label>\n`;
      // Data property values
      if (inst.dataPropertyValues) {
        for (const dpv of inst.dataPropertyValues) {
          const dp = dataProperties.find(d => d.id === dpv.propertyId);
          if (dp) {
            xml += `    <${prefix}:${escXml(dp.name)}>${escXml(String(dpv.value))}</${prefix}:${escXml(dp.name)}>\n`;
          }
        }
      }
      // Object property values
      if (inst.objectPropertyValues) {
        for (const opv of inst.objectPropertyValues) {
          const rel = relationships.find(r => r.id === opv.propertyId);
          if (rel) {
            const target = instances.find(i => i.id === opv.targetId);
            if (target) {
              const relIri = `${ns}rel/${rel.id}`;
              const targetIri = `${ns}inst/${target.id}`;
              xml += `    <${prefix}:${escXml(rel.name)} rdf:resource="${targetIri}"/>\n`;
            }
          }
        }
      }
      xml += `  </owl:NamedIndividual>\n\n`;
    }
  }

  xml += `</rdf:RDF>\n`;
  return xml;
}

function escXml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// 主推理接口
app.get('/api/inference/:ontologyId', async (req, res) => {
  const { ontologyId } = req.params;
  const ontologyRow = getDB().prepare('SELECT * FROM ontologies WHERE id = ?').get(ontologyId);
  if (!ontologyRow) {
    return res.status(404).json({ error: '本体不存在' });
  }

  // 尝试调用 Pellet 推理微服务
  try {
    const rdfXml = buildRdfXml(ontologyId);
    if (!rdfXml) {
      return res.status(500).json({ error: '无法构建 OWL 数据' });
    }

    console.log(`[推理] 正在调用 Pellet 推理引擎...`);

    const response = await fetch(`${PELLET_SERVICE_URL}/reason`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/rdf+xml; charset=utf-8' },
      body: rdfXml,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Pellet 服务返回 ${response.status}: ${errText}`);
    }

    const pelletResult = await response.json();
    console.log(`[推理] Pellet 推理完成: ${pelletResult.summary.totalClasses} 类, ${pelletResult.summary.totalInheritanceChains} 继承链, ${pelletResult.summary.totalImplicitRelationships} 隐式关系`);

    // 后处理：重新计算健康度，调整孤立概念判定
    // Pellet 微服务可能将所有叶子节点都标记为孤立概念，这不合理
    console.log(`[推理后处理] 开始处理 ${pelletResult.issues?.length || 0} 个问题`);
    const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
    const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
    console.log(`[推理后处理] 数据库中有 ${concepts.length} 个概念, ${relationships.length} 个关系`);

    // 检查有多少关系有约束
    const relsWithConstraints = relationships.filter(r => {
      const c = r.constraints || {};
      return c.allValuesFrom || c.someValuesFrom;
    });
    console.log(`[推理后处理] 有 allValuesFrom/someValuesFrom 约束的关系数: ${relsWithConstraints.length}`);
    if (relsWithConstraints.length > 0) {
      console.log(`[推理后处理] 示例约束:`, JSON.stringify(relsWithConstraints[0].constraints));
    }

    const conceptMap = {};
    concepts.forEach(c => { conceptMap[c.id] = c; });

    // 重新评估孤立概念：被 Restriction 引用的概念不算孤立
    let filteredCount = 0;
    const filteredIssues = (pelletResult.issues || []).filter(issue => {
      if (issue.type !== 'isolated_concept') return true;
      // 提取概念名称
      const match = issue.message.match(/概念「([^」]+)」/);
      if (!match) return true;
      const conceptName = match[1];
      // 检查是否有关系引用此概念
      const isReferenced = relationships.some(r => {
        const constraints = r.constraints || {};
        const extractLocalName = (iri) => {
          if (!iri) return '';
          const hashIdx = iri.lastIndexOf('#');
          const slashIdx = iri.lastIndexOf('/');
          const sepIdx = Math.max(hashIdx, slashIdx);
          return sepIdx >= 0 ? iri.substring(sepIdx + 1) : iri;
        };
        return extractLocalName(constraints.allValuesFrom) === conceptName ||
               extractLocalName(constraints.someValuesFrom) === conceptName;
      });
      if (isReferenced) filteredCount++;
      return !isReferenced; // 如果被引用，则过滤掉（不算孤立）
    });

    console.log(`[推理后处理] 过滤掉 ${filteredCount} 个被 Restriction 引用的孤立概念警告`);
    console.log(`[推理后处理] 过滤后问题数: ${filteredIssues.length}`);

    // 重新计算健康度
    // 错误：每个扣 15 分（上限 100）
    // 警告：总扣分上限 30 分（避免大量叶子节点把健康度压到 0）
    const errorCount = filteredIssues.filter(i => i.level === 'error').length;
    const warningCount = filteredIssues.filter(i => i.level === 'warning').length;
    const errorDeduction = Math.min(errorCount * 15, 100);
    const warningDeduction = Math.min(warningCount * 0.5, 30);
    const healthScore = Math.max(0, Math.round(100 - errorDeduction - warningDeduction));

    console.log(`[推理后处理] 健康度: ${healthScore}, 错误: ${errorCount}, 警告: ${warningCount}`);

    // 返回 Pellet 推理结果（带 engine 标记和后处理）
    res.json({
      engine: 'Pellet',
      ...pelletResult,
      summary: {
        ...pelletResult.summary,
        healthScore,
        errorCount,
        warningCount,
        totalIssues: filteredIssues.length,
      },
      issues: filteredIssues,
    });
  } catch (err) {
    console.error('[推理] Pellet 调用失败，降级到本地推理:', err.message);

    // Fallback: 本地推理
    const localResult = localInference(ontologyId);
    res.json({
      engine: 'local',
      ...localResult,
    });
  }
});

// 本地推理 fallback
function localInference(ontologyId) {
  const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
  const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
  const dataProperties = getDB().prepare('SELECT * FROM data_properties WHERE ontology_id = ?').all(ontologyId).map(rowToDataProperty);
  const instances = getDB().prepare('SELECT * FROM instances WHERE ontology_id = ?').all(ontologyId).map(rowToInstance);
  const conceptMap = {};
  concepts.forEach(c => { conceptMap[c.id] = c; });

  // 1. 继承链
  const inheritanceChains = [];
  function getAncestors(conceptId, visited = new Set()) {
    if (visited.has(conceptId)) return [];
    visited.add(conceptId);
    const concept = conceptMap[conceptId];
    if (!concept || !concept.parentId || !conceptMap[concept.parentId]) return [];
    const parent = conceptMap[concept.parentId];
    return [parent, ...getAncestors(parent.id, visited)];
  }
  for (const c of concepts) {
    const ancestors = getAncestors(c.id);
    if (ancestors.length >= 2) {
      inheritanceChains.push({
        concept: { id: c.id, label: c.label || c.name, icon: c.icon },
        chain: ancestors.map(a => ({ id: a.id, label: a.label || a.name, icon: a.icon })),
      });
    }
  }

  // 2. 属性继承
  const inheritedProperties = [];
  for (const c of concepts) {
    const ancestors = getAncestors(c.id);
    if (ancestors.length === 0) continue;
    const ancestorIds = ancestors.map(a => a.id);
    const inheritedRels = relationships.filter(r => ancestorIds.includes(r.domainId) && r.domainId !== c.id);
    const inheritedDPs = dataProperties.filter(d => ancestorIds.includes(d.domainId) && d.domainId !== c.id);
    if (inheritedRels.length > 0 || inheritedDPs.length > 0) {
      inheritedProperties.push({
        concept: { id: c.id, label: c.label || c.name, icon: c.icon },
        fromAncestor: ancestors.find(a => a.id === (inheritedRels[0]?.domainId || inheritedDPs[0]?.domainId)),
        relationships: inheritedRels.map(r => ({ name: r.name, id: r.id })),
        dataProperties: inheritedDPs.map(d => ({ name: d.name, id: d.id })),
      });
    }
  }

  // 3. 隐式关系
  const implicitRelationships = [];
  for (const r1 of relationships) {
    for (const r2 of relationships) {
      if (r1.rangeId && r2.domainId && r1.rangeId === r2.domainId && r1.id !== r2.id) {
        const source = conceptMap[r1.domainId];
        const mid = conceptMap[r1.rangeId];
        const target = conceptMap[r2.rangeId];
        if (source && mid && target) {
          implicitRelationships.push({
            sourceConcept: { id: source.id, label: source.label || source.name, icon: source.icon },
            viaRelation: r1.name,
            midConcept: { id: mid.id, label: mid.label || mid.name, icon: mid.icon },
            viaRelation2: r2.name,
            targetConcept: { id: target.id, label: target.label || target.name, icon: target.icon },
          });
        }
      }
    }
  }

  // 4. 一致性检验
  const issues = [];
  for (const r of relationships) {
    if (r.domainId && !conceptMap[r.domainId]) issues.push({ level: 'error', type: 'broken_domain', message: `关系属性「${r.name}」的定义域指向不存在的概念` });
    if (r.rangeId && !conceptMap[r.rangeId]) issues.push({ level: 'error', type: 'broken_range', message: `关系属性「${r.name}」的值域指向不存在的概念` });
  }
  for (const inst of instances) {
    if (inst.conceptId && !conceptMap[inst.conceptId]) issues.push({ level: 'error', type: 'orphan_instance', message: `实例「${inst.name}」的所属概念已不存在` });
  }
  for (const c of concepts) {
    const visited = new Set();
    let cur = c;
    while (cur && cur.parentId) {
      if (visited.has(cur.id)) { issues.push({ level: 'error', type: 'cyclic_inheritance', message: `概念「${c.label || c.name}」存在循环继承` }); break; }
      visited.add(cur.id);
      cur = conceptMap[cur.parentId];
    }
  }
  for (const c of concepts) {
    const hasParent = c.parentId && conceptMap[c.parentId];
    const hasChildren = concepts.some(ch => ch.parentId === c.id);
    const hasRelations = relationships.some(r => r.domainId === c.id || r.rangeId === c.id);
    const hasInstances = instances.some(i => i.conceptId === c.id);
    const hasDataProps = dataProperties.some(d => d.domainId === c.id);

    // 检查是否有 owl:Restriction 约束引用此概念
    // 约束中存储的是原始 OWL IRI（如 #MozzarellaTopping），需要与概念的 name 匹配
    const conceptName = c.name || c.label;
    const isReferencedByRestriction = relationships.some(r => {
      const constraints = r.constraints || {};
      const allValuesFrom = constraints.allValuesFrom || '';
      const someValuesFrom = constraints.someValuesFrom || '';
      // 提取 IRI 的本地名称（如 #MozzarellaTopping → MozzarellaTopping）
      const extractLocalName = (iri) => {
        if (!iri) return '';
        const hashIdx = iri.lastIndexOf('#');
        const slashIdx = iri.lastIndexOf('/');
        const sepIdx = Math.max(hashIdx, slashIdx);
        return sepIdx >= 0 ? iri.substring(sepIdx + 1) : iri;
      };
      return extractLocalName(allValuesFrom) === conceptName ||
             extractLocalName(someValuesFrom) === conceptName;
    });

    // 叶子节点（无父类但有子类或约束引用）不算孤立
    // 只有完全没有任何连接的概念才算孤立
    if (!hasParent && !hasChildren && !hasRelations && !hasInstances && !hasDataProps && !isReferencedByRestriction) {
      issues.push({ level: 'warning', type: 'isolated_concept', message: `概念「${c.label || c.name}」是孤立的` });
    }
  }

  // 5. 路径发现
  const paths = [];
  function findPaths(startId, endId, maxDepth = 3) {
    const queue = [{ id: startId, path: [], depth: 0 }];
    const visited = new Set();
    const results = [];
    while (queue.length > 0 && results.length < 5) {
      const { id, path, depth } = queue.shift();
      if (depth > maxDepth || visited.has(id)) continue;
      visited.add(id);
      if (id === endId && path.length > 0) { results.push(path); continue; }
      for (const r of relationships) {
        if (r.domainId === id && !visited.has(r.rangeId) && r.rangeId) {
          const target = conceptMap[r.rangeId];
          if (target) queue.push({ id: r.rangeId, path: [...path, { relation: r.name, target: target.label || target.name }], depth: depth + 1 });
        }
      }
    }
    return results;
  }
  const topConcepts = concepts.filter(c => !c.parentId).slice(0, 5);
  for (let i = 0; i < topConcepts.length; i++) {
    for (let j = i + 1; j < topConcepts.length && paths.length < 8; j++) {
      for (const p of findPaths(topConcepts[i].id, topConcepts[j].id)) {
        paths.push({
          from: { label: topConcepts[i].label || topConcepts[i].name, icon: topConcepts[i].icon },
          to: { label: topConcepts[j].label || topConcepts[j].name, icon: topConcepts[j].icon },
          steps: p,
        });
      }
    }
  }

  const errorCount = issues.filter(i => i.level === 'error').length;
  const warningCount = issues.filter(i => i.level === 'warning').length;

  // 健康度计算：使用比例而非绝对值，避免大型本体因概念多而得分过低
  // 基础分 100，按问题比例扣分
  const totalConcepts = concepts.length || 1;
  const errorRatio = errorCount / totalConcepts;  // 错误比例
  const warningRatio = warningCount / totalConcepts;  // 警告比例

  // 错误每个扣 30 分（按比例），警告每个扣 3 分（按比例）
  // 这样 100 个概念中有 10 个警告 → 扣 3 分，健康度 97
  // 1000 个概念中有 100 个警告 → 扣 3 分，健康度 97（公平）
  const healthScore = Math.max(0, Math.round(
    100 - errorRatio * 30 * 100 - warningRatio * 3 * 100
  ));

  return {
    summary: {
      totalInheritanceChains: inheritanceChains.length,
      totalInheritedProperties: inheritedProperties.length,
      totalImplicitRelationships: implicitRelationships.length,
      totalIssues: issues.length,
      errorCount, warningCount,
      totalPaths: paths.length,
      healthScore,
    },
    inheritanceChains: inheritanceChains.slice(0, 20),
    inheritedProperties: inheritedProperties.slice(0, 20),
    implicitRelationships: implicitRelationships.slice(0, 20),
    issues,
    paths: paths.slice(0, 10),
  };
}

// ============================================================
// 交互式推理 API
// ============================================================

/**
 * POST /api/reasoning/individual/:ontologyId
 * 个体推理分析：选择一个实例，展示推理引擎推导出的完整信息
 */
app.post('/api/reasoning/individual/:ontologyId', (req, res) => {
  const { ontologyId } = req.params;
  const { instanceId } = req.body;

  const instances = getDB().prepare('SELECT * FROM instances WHERE ontology_id = ?').all(ontologyId).map(rowToInstance);
  const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
  const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
  const dataProperties = getDB().prepare('SELECT * FROM data_properties WHERE ontology_id = ?').all(ontologyId).map(rowToDataProperty);
  const conceptMap = {};
  concepts.forEach(c => { conceptMap[c.id] = c; });

  const instance = instances.find(i => i.id === instanceId);
  if (!instance) return res.status(404).json({ error: '实例不存在' });

  // 1. 显式类型 + 完整继承链
  const directConcept = conceptMap[instance.conceptId];
  const allTypes = [];
  const inheritanceChain = [];
  if (directConcept) {
    allTypes.push({ id: directConcept.id, label: directConcept.label || directConcept.name, icon: directConcept.icon, explicit: true });
    let cur = directConcept;
    while (cur && cur.parentId) {
      const parent = conceptMap[cur.parentId];
      if (!parent) break;
      inheritanceChain.push(parent.label || parent.name);
      allTypes.push({ id: parent.id, label: parent.label || parent.name, icon: parent.icon, explicit: false, inferred: true });
      cur = parent;
    }
  }

  // 2. 显式数据属性
  const explicitDPs = Object.entries(instance.properties || {}).map(([k, v]) => {
    const dp = dataProperties.find(d => d.name === k);
    return { name: k, value: v, dataType: dp?.dataType || '字符串', inherited: false };
  });

  // 3. 继承的数据属性（来自父概念的）
  const inheritedDPs = [];
  for (const t of allTypes.filter(t => t.inferred)) {
    const parentDPs = dataProperties.filter(d => d.domainId === t.id);
    for (const dp of parentDPs) {
      if (!explicitDPs.find(e => e.name === dp.name) && !inheritedDPs.find(e => e.name === dp.name)) {
        inheritedDPs.push({ name: dp.name, value: '（待填写）', dataType: dp.dataType, inherited: true, from: t.label });
      }
    }
  }

  // 4. 可用关系（基于类型的 domain/range 约束）
  const allTypeIds = allTypes.map(t => t.id);
  const availableRels = relationships.filter(r => allTypeIds.includes(r.domainId));
  const possibleRelations = availableRels.map(r => {
    const target = conceptMap[r.rangeId];
    const matchingInstances = instances.filter(i => {
      if (!i.conceptId) return false;
      const instConcept = conceptMap[i.conceptId];
      if (!instConcept) return false;
      // 检查实例的概念是否是 range 概念的子类或本身
      if (instConcept.id === r.rangeId) return true;
      let cur = instConcept;
      while (cur && cur.parentId) {
        if (cur.parentId === r.rangeId) return true;
        cur = conceptMap[cur.parentId];
      }
      return false;
    });
    return {
      name: r.name,
      targetConcept: target?.label || target?.name || '未知',
      possibleTargets: matchingInstances.map(i => ({ id: i.id, name: i.name })),
    };
  });

  // 5. 约束推导
  const constraints = [];
  for (const rel of availableRels) {
    const target = conceptMap[rel.rangeId];
    if (target) {
      constraints.push({
        type: 'relation_required',
        description: `作为${directConcept?.label || '该类型'}，${instance.name} 可以通过「${rel.name}」关联到「${target.label || target.name}」`,
        property: rel.name,
        targetConcept: target.label || target.name,
      });
    }
  }
  // 继承的约束
  for (const t of allTypes.filter(t => t.inferred)) {
    const parentRels = relationships.filter(r => r.domainId === t.id);
    for (const rel of parentRels) {
      const target = conceptMap[rel.rangeId];
      if (target) {
        constraints.push({
          type: 'inherited_relation',
          description: `继承自${t.label}：可以通过「${rel.name}」关联到「${target.label || target.name}」`,
          property: rel.name,
          from: t.label,
          targetConcept: target.label || target.name,
        });
      }
    }
  }

  // 6. 推理结论
  const insights = [];
  if (inheritanceChain.length > 0) {
    insights.push(`${instance.name} 的完整类型链为：${directConcept?.label} → ${inheritanceChain.join(' → ')}，因此它继承了所有父类型的属性和关系约束。`);
  }
  if (inheritedDPs.length > 0) {
    insights.push(`基于类型继承，${instance.name} 还可以拥有 ${inheritedDPs.length} 个来自父概念的数据属性：${inheritedDPs.map(d => d.name).join('、')}。`);
  }
  if (possibleRelations.length > 0) {
    insights.push(`${instance.name} 可以参与 ${possibleRelations.length} 种关系：${possibleRelations.map(r => r.name).join('、')}。`);
  }

  res.json({
    instance: { id: instance.id, name: instance.name },
    explicitTypes: allTypes.filter(t => t.explicit),
    inferredTypes: allTypes.filter(t => t.inferred),
    inheritanceChain,
    explicitDataProperties: explicitDPs,
    inheritedDataProperties: inheritedDPs,
    possibleRelations,
    constraints,
    insights,
  });
});

/**
 * POST /api/reasoning/predict/:ontologyId
 * 预测沙盒：给定部分信息，推理引擎预测完整画像
 */
app.post('/api/reasoning/predict/:ontologyId', (req, res) => {
  const { ontologyId } = req.params;
  const { conceptId, name, properties } = req.body;

  const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
  const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
  const dataProperties = getDB().prepare('SELECT * FROM data_properties WHERE ontology_id = ?').all(ontologyId).map(rowToDataProperty);
  const instances = getDB().prepare('SELECT * FROM instances WHERE ontology_id = ?').all(ontologyId).map(rowToInstance);
  const conceptMap = {};
  concepts.forEach(c => { conceptMap[c.id] = c; });

  const concept = conceptMap[conceptId];
  if (!concept) return res.status(404).json({ error: '概念不存在' });

  // 1. 完整类型链
  const typeChain = [{ id: concept.id, label: concept.label || concept.name, icon: concept.icon }];
  let cur = concept;
  while (cur && cur.parentId) {
    const parent = conceptMap[cur.parentId];
    if (!parent) break;
    typeChain.push({ id: parent.id, label: parent.label || parent.name, icon: parent.icon });
    cur = parent;
  }

  // 2. 所有需要的数据属性（自身 + 继承的）
  const allTypeIds = typeChain.map(t => t.id);
  const requiredDPs = [];
  for (const tid of allTypeIds) {
    const dps = dataProperties.filter(d => d.domainId === tid);
    for (const dp of dps) {
      if (!requiredDPs.find(r => r.name === dp.name)) {
        const userValue = properties?.[dp.name];
        const sourceConcept = conceptMap[tid];
        requiredDPs.push({
          name: dp.name,
          dataType: dp.dataType,
          provided: userValue !== undefined,
          value: userValue ?? null,
          source: sourceConcept?.label || sourceConcept?.name,
          isOwn: tid === conceptId,
        });
      }
    }
  }

  // 3. 所有可用关系
  const availableRels = [];
  for (const tid of allTypeIds) {
    const rels = relationships.filter(r => r.domainId === tid);
    for (const rel of rels) {
      if (!availableRels.find(r => r.name === rel.name)) {
        const target = conceptMap[rel.rangeId];
        const candidates = instances.filter(i => {
          if (!i.conceptId) return false;
          const instConcept = conceptMap[i.conceptId];
          if (!instConcept) return false;
          if (instConcept.id === rel.rangeId) return true;
          let c = instConcept;
          while (c && c.parentId) {
            if (c.parentId === rel.rangeId) return true;
            c = conceptMap[c.parentId];
          }
          return false;
        });
        const sourceConcept = conceptMap[tid];
        availableRels.push({
          name: rel.name,
          targetConcept: target?.label || '未知',
          candidates: candidates.map(i => ({ id: i.id, name: i.name })),
          source: sourceConcept?.label || sourceConcept?.name,
          isOwn: tid === conceptId,
        });
      }
    }
  }

  // 4. 生成预测结论
  const predictions = [];
  const missingDPs = requiredDPs.filter(d => !d.provided);
  if (missingDPs.length > 0) {
    predictions.push({
      type: 'missing_properties',
      severity: 'info',
      description: `要完整描述「${name || '该实例'}」，还需要填写 ${missingDPs.length} 个属性：${missingDPs.map(d => d.name).join('、')}`,
      items: missingDPs.map(d => d.name),
    });
  }
  if (availableRels.length > 0) {
    predictions.push({
      type: 'suggested_relations',
      severity: 'info',
      description: `基于类型定义，「${name || '该实例'}」可以参与 ${availableRels.length} 种关系：${availableRels.map(r => `「${r.name}」→ ${r.targetConcept}`).join('、')}`,
      items: availableRels.map(r => ({ name: r.name, target: r.targetConcept, candidates: r.candidates })),
    });
  }
  if (typeChain.length > 1) {
    predictions.push({
      type: 'type_inheritance',
      severity: 'success',
      description: `「${name || '该实例'}」作为${concept.label}，同时也是${typeChain.slice(1).map(t => t.label).join('、')}（继承），自动拥有所有父类型的属性和关系`,
      items: typeChain.slice(1).map(t => t.label),
    });
  }

  // 5. 兼容性检查
  const compatibility = [];
  // 检查是否与现有实例冲突（同名检查）
  if (name) {
    const existing = instances.find(i => i.name === name);
    if (existing) {
      compatibility.push({
        type: 'name_conflict',
        severity: 'warning',
        description: `名称「${name}」已被使用，对应实例类型为「${conceptMap[existing.conceptId]?.label || '未知'}」`,
      });
    }
  }

  res.json({
    entityName: name || '（未命名）',
    concept: { id: concept.id, label: concept.label || concept.name, icon: concept.icon },
    typeChain,
    requiredDataProperties: requiredDPs,
    availableRelations: availableRels,
    predictions,
    compatibility,
  });
});

/**
 * POST /api/reasoning/whatif/:ontologyId
 * 假设推理：如果添加某个关系/属性，会发生什么？
 */
app.post('/api/reasoning/whatif/:ontologyId', (req, res) => {
  const { ontologyId } = req.params;
  const { sourceId, relationName, targetId, action } = req.body;

  const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
  const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
  const instances = getDB().prepare('SELECT * FROM instances WHERE ontology_id = ?').all(ontologyId).map(rowToInstance);
  const conceptMap = {};
  concepts.forEach(c => { conceptMap[c.id] = c; });

  const source = instances.find(i => i.id === sourceId);
  const target = instances.find(i => i.id === targetId);
  if (!source) return res.status(404).json({ error: '源实例不存在' });
  if (!target) return res.status(404).json({ error: '目标实例不存在' });

  const sourceConcept = conceptMap[source.conceptId];
  const targetConcept = conceptMap[target.conceptId];

  // 检查目标关系是否存在
  let relationship = relationships.find(r => r.name === relationName);
  if (!relationship) return res.status(404).json({ error: `关系「${relationName}」不存在` });

  const consequences = [];
  const conflicts = [];

  // 1. 类型兼容性检查
  const sourceTypeChain = [];
  if (sourceConcept) {
    sourceTypeChain.push(sourceConcept);
    let c = sourceConcept;
    while (c && c.parentId) {
      const p = conceptMap[c.parentId];
      if (p) sourceTypeChain.push(p);
      c = p;
    }
  }
  const targetTypeChain = [];
  if (targetConcept) {
    targetTypeChain.push(targetConcept);
    let c = targetConcept;
    while (c && c.parentId) {
      const p = conceptMap[c.parentId];
      if (p) targetTypeChain.push(p);
      c = p;
    }
  }

  const sourceTypeIds = sourceTypeChain.map(c => c.id);
  const targetTypeIds = targetTypeChain.map(c => c.id);

  // domain 检查
  if (!sourceTypeIds.includes(relationship.domainId)) {
    conflicts.push({
      type: 'domain_violation',
      severity: 'error',
      description: `关系「${relationship.name}」的定义域是「${conceptMap[relationship.domainId]?.label || '未知'}」，但「${source.name}」的类型是「${sourceConcept?.label || '未知'}」，类型不兼容`,
    });
  }

  // range 检查
  if (!targetTypeIds.includes(relationship.rangeId)) {
    conflicts.push({
      type: 'range_violation',
      severity: 'error',
      description: `关系「${relationship.name}」的值域是「${conceptMap[relationship.rangeId]?.label || '未知'}」，但「${target.name}」的类型是「${targetConcept?.label || '未知'}」，类型不兼容`,
    });
  }

  // 2. 传递性推导
  if (conflicts.length === 0) {
    consequences.push({
      type: 'relation_established',
      description: `建立关系：${source.name} —[${relationship.name}]→ ${target.name}`,
    });

    // 检查是否能通过这条关系推导出更多隐式关系
    // 如果目标实例有其他关系，可能形成链式推导
    const targetRels = relationships.filter(r => r.domainId === target.conceptId);
    for (const tr of targetRels) {
      const trTarget = conceptMap[tr.rangeId];
      const trTargetInstances = instances.filter(i => {
        if (!i.conceptId) return false;
        const ic = conceptMap[i.conceptId];
        if (!ic) return false;
        if (ic.id === tr.rangeId) return true;
        let c = ic;
        while (c && c.parentId) {
          if (c.parentId === tr.rangeId) return true;
          c = conceptMap[c.parentId];
        }
        return false;
      });
      if (trTargetInstances.length > 0) {
        consequences.push({
          type: 'chain_inference',
          description: `链式推导：${source.name} —[${relationship.name}]→ ${target.name} —[${tr.name}]→ ${trTarget?.label || '未知'}（可选 ${trTargetInstances.map(i => i.name).join('、')}）`,
        });
      }
    }

    // 3. 反向关系检查
    const inverseRels = relationships.filter(r => r.rangeId === source.conceptId && r.domainId === target.conceptId);
    if (inverseRels.length > 0) {
      for (const inv of inverseRels) {
        consequences.push({
          type: 'inverse_suggestion',
          description: `建议同时建立反向关系：${target.name} —[${inv.name}]→ ${source.name}`,
        });
      }
    }
  }

  // 4. 总结
  let summary = '';
  if (conflicts.length > 0) {
    summary = `不能添加该关系，存在 ${conflicts.length} 个类型冲突。`;
  } else {
    summary = `可以添加该关系。将产生 ${consequences.length} 条推导结果。`;
  }

  res.json({
    source: { name: source.name, concept: sourceConcept?.label },
    relation: relationship.name,
    target: { name: target.name, concept: targetConcept?.label },
    valid: conflicts.length === 0,
    consequences,
    conflicts,
    summary,
  });
});

/**
 * POST /api/reasoning/explore/:ontologyId
 * 关系探索：查找两个概念/实例之间的所有关系路径
 */
app.post('/api/reasoning/explore/:ontologyId', (req, res) => {
  const { ontologyId } = req.params;
  const { fromId, toId, searchType } = req.body; // searchType: 'concept' | 'instance'

  const concepts = getDB().prepare('SELECT * FROM concepts WHERE ontology_id = ?').all(ontologyId).map(rowToConcept);
  const relationships = getDB().prepare('SELECT * FROM relationships WHERE ontology_id = ?').all(ontologyId).map(rowToRelationship);
  const instances = getDB().prepare('SELECT * FROM instances WHERE ontology_id = ?').all(ontologyId).map(rowToInstance);
  const conceptMap = {};
  concepts.forEach(c => { conceptMap[c.id] = c; });

  let paths = [];

  if (searchType === 'concept') {
    // 概念间路径搜索（通过关系属性的 domain/range）
    const fromConcept = concepts.find(c => c.id === fromId);
    const toConcept = concepts.find(c => c.id === toId);
    if (!fromConcept || !toConcept) return res.status(404).json({ error: '概念不存在' });

    // BFS
    const queue = [{ id: fromId, path: [], depth: 0 }];
    const visited = new Set();
    while (queue.length > 0 && paths.length < 10) {
      const { id, path, depth } = queue.shift();
      if (depth > 4 || visited.has(id)) continue;
      visited.add(id);
      if (id === toId && path.length > 0) { paths.push(path); continue; }
      for (const r of relationships) {
        if (r.domainId === id && r.rangeId && !visited.has(r.rangeId)) {
          const target = conceptMap[r.rangeId];
          if (target) {
            queue.push({
              id: r.rangeId,
              path: [...path, {
                from: conceptMap[r.domainId]?.label || conceptMap[r.domainId]?.name,
                relation: r.name,
                to: target.label || target.name,
              }],
              depth: depth + 1,
            });
          }
        }
      }
    }
  } else {
    // 实例间路径搜索（通过关系属性的 domain/range 约束 + 实例类型）
    const fromInst = instances.find(i => i.id === fromId);
    const toInst = instances.find(i => i.id === toId);
    if (!fromInst || !toInst) return res.status(404).json({ error: '实例不存在' });

    // 构建实例关系图（基于类型约束）
    const instanceRels = {};
    for (const inst of instances) {
      const instConcept = conceptMap[inst.conceptId];
      if (!instConcept) continue;
      // 获取该概念及其子概念可用的关系
      const rels = relationships.filter(r => r.domainId === instConcept.id);
      for (const rel of rels) {
        // 找到满足 range 约束的目标实例
        const targets = instances.filter(t => {
          const tConcept = conceptMap[t.conceptId];
          if (!tConcept) return false;
          if (tConcept.id === rel.rangeId) return true;
          let c = tConcept;
          while (c && c.parentId) {
            if (c.parentId === rel.rangeId) return true;
            c = conceptMap[c.parentId];
          }
          return false;
        });
        if (!instanceRels[inst.id]) instanceRels[inst.id] = [];
        for (const t of targets) {
          instanceRels[inst.id].push({
            relation: rel.name,
            targetId: t.id,
            targetName: t.name,
          });
        }
      }
    }

    // BFS on instance graph
    const queue = [{ id: fromId, path: [], depth: 0 }];
    const visited = new Set();
    while (queue.length > 0 && paths.length < 10) {
      const { id, path, depth } = queue.shift();
      if (depth > 3 || visited.has(id)) continue;
      visited.add(id);
      if (id === toId && path.length > 0) { paths.push(path); continue; }
      for (const edge of (instanceRels[id] || [])) {
        if (!visited.has(edge.targetId)) {
          queue.push({
            id: edge.targetId,
            path: [...path, {
              from: instances.find(i => i.id === id)?.name || '?',
              relation: edge.relation,
              to: edge.targetName,
            }],
            depth: depth + 1,
          });
        }
      }
    }
  }

  res.json({
    paths,
    found: paths.length > 0,
    count: paths.length,
  });
});

// ============================================================
// CSV 导入 MVP：上传 → 推断 → 映射 → 写入本体
// ============================================================

// 1. 上传 CSV 文件 + 自动推断 Schema
app.post('/api/raw-uploads/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '未上传文件' });
    if (!req.file.originalname.toLowerCase().endsWith('.csv') && !req.file.originalname.toLowerCase().endsWith('.xlsx')) {
      return res.status(400).json({ error: '仅支持 CSV 文件' });
    }

    const { id, name, filePath } = saveUploadedFile(req.file.buffer, req.file.originalname);
    const { schema, rowCount, preview } = await inferSchema(filePath);

    // 保存上传记录
    getDB().prepare(`INSERT INTO raw_uploads (id, name, file_path, schema_json, row_count, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'uploaded', ?)`).run(
      id, name, filePath, JSON.stringify(schema), rowCount, new Date().toISOString()
    );

    res.json({ id, name, schema, rowCount, preview });
  } catch (err) {
    console.error('[CSV上传] 错误:', err);
    res.status(500).json({ error: `上传失败: ${err.message}` });
  }
});

// 2. 获取上传历史列表
app.get('/api/raw-uploads', (req, res) => {
  const rows = getDB().prepare('SELECT * FROM raw_uploads ORDER BY created_at DESC').all();
  res.json(rows.map(r => ({
    ...r,
    schema: (() => { try { return JSON.parse(r.schema_json); } catch { return []; } })(),
  })));
});

// 3. 创建映射配置
app.post('/api/csv-mappings', (req, res) => {
  const { uploadId, ontologyId, newOntologyName, conceptName, existingConceptId, entityKeyColumn, columnMapping } = req.body;
  // 校验：新建概念模式需要 conceptName，使用已有概念模式需要 existingConceptId
  if (!uploadId || !entityKeyColumn || !columnMapping) {
    return res.status(400).json({ error: '缺少必要参数' });
  }
  if (!conceptName && !existingConceptId) {
    return res.status(400).json({ error: '请提供概念名称或选择已有概念' });
  }

  // 支持两种模式：使用现有本体 or 创建新本体
  let resolvedOntologyId = ontologyId;
  let newOntologyId = null;

  if (newOntologyName && newOntologyName.trim()) {
    // 创建新本体
    const now = new Date().toISOString();
    let prefix = newOntologyName.trim().slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!prefix) prefix = 'ONT';
    newOntologyId = uuidv4();
    getDB().prepare(`INSERT INTO ontologies (id, name, prefix, namespace, description, version, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      newOntologyId,
      newOntologyName.trim(),
      prefix || 'ENT',
      `http://example.org/${encodeURIComponent(newOntologyName.trim())}`,
      `从 CSV 导入自动创建`,
      '1.0.0',
      now, now
    );
    resolvedOntologyId = newOntologyId;
  }

  if (!resolvedOntologyId) {
    return res.status(400).json({ error: '未指定本体且未提供新本体名称' });
  }

  // 如果使用已有概念，查询概念名称用于填充 concept_name（NOT NULL 约束）
  let resolvedConceptName = conceptName;
  if (!resolvedConceptName && existingConceptId) {
    const existingConcept = getDB().prepare('SELECT name FROM concepts WHERE id = ?').get(existingConceptId);
    resolvedConceptName = existingConcept ? existingConcept.name : '未知概念';
  }

  const id = uuidv4();
  getDB().prepare(`INSERT INTO csv_mappings (id, upload_id, ontology_id, concept_name, existing_concept_id, entity_key_column, column_mapping, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?)`).run(
    id, uploadId, resolvedOntologyId, resolvedConceptName, existingConceptId || null, entityKeyColumn,
    JSON.stringify(columnMapping), new Date().toISOString()
  );

  res.status(201).json({
    id, uploadId, ontologyId: resolvedOntologyId,
    newOntologyId, // 前端用这个切换到新本体
    conceptName: conceptName || null,
    existingConceptId: existingConceptId || null,
    entityKeyColumn, columnMapping, status: 'draft',
  });
});

// 4. 执行映射 → 写入本体
app.post('/api/csv-mappings/:id/execute', async (req, res) => {
  try {
    const mapping = getDB().prepare('SELECT * FROM csv_mappings WHERE id = ?').get(req.params.id);
    if (!mapping) return res.status(404).json({ error: '映射配置不存在' });
    if (mapping.status === 'applied') return res.status(400).json({ error: '该映射已执行过' });

    const result = await executeMapping(mapping, getDB());
    res.json({
      success: true,
      conceptId: result.conceptId,
      instancesCreated: result.instancesCreated,
      dataPropertiesCreated: result.dataPropertiesCreated,
      conceptName: mapping.concept_name,
    });
  } catch (err) {
    console.error('[CSV映射执行] 错误:', err);
    res.status(500).json({ error: `映射执行失败: ${err.message}` });
  }
});

// 5. 从关系元数据 CSV 解析（不创建，仅返回解析结果供用户确认）
app.post('/api/parse-relationships', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '未上传文件' });
    if (!req.file.originalname.toLowerCase().endsWith('.csv')) {
      return res.status(400).json({ error: '仅支持 CSV 文件' });
    }

    // 保存上传的 CSV 文件
    const { filePath } = saveUploadedFile(req.file.buffer, req.file.originalname);

    // 解析关系元数据
    const parsed = await parseRelationshipCsv(filePath);

    // 为每条关系生成建议名称
    // 逻辑：优先从语义描述提取动词，提取不出则用关系类型的值
    const extractRelVerb = (description) => {
      if (!description) return null;
      const verbs = ['归属于', '关联到', '对应', '属于', '包含', '使用', '出发', '到达', '隶属', '购买', '拥有', '管理', '负责'];
      for (const verb of verbs) {
        if (description.includes(verb)) return verb;
      }
      return null;
    };

    const relationshipsWithSuggestions = parsed.relationships.map((rel, idx) => {
      const currentName = rel.type || '关联';
      const verbFromDesc = rel.description ? extractRelVerb(rel.description) : null;
      const suggestedName = verbFromDesc || currentName;
      const shouldSuggest = verbFromDesc && verbFromDesc !== currentName;

      return {
        id: idx,
        sourceEntity: rel.sourceEntity,
        targetEntity: rel.targetEntity,
        sourceAttribute: rel.sourceAttribute,
        currentName,
        suggestedName: suggestedName || currentName,
        shouldSuggest,
        description: rel.description || '',
        cardinality: rel.cardinality,
        type: rel.type,
      };
    });

    res.json({
      success: true,
      entities: parsed.entities,
      dataProperties: parsed.dataProperties,
      relationships: relationshipsWithSuggestions,
      stats: {
        concepts: parsed.entities.length,
        dataProperties: parsed.dataProperties.length,
        relationships: parsed.relationships.length,
        withSuggestions: relationshipsWithSuggestions.filter(r => r.shouldSuggest).length,
      },
    });
  } catch (err) {
    console.error('[CSV解析] 错误:', err);
    res.status(500).json({ error: `解析失败: ${err.message}` });
  }
});

// 6. 从关系元数据 CSV 自动生成本体（支持传入用户确认的关系名称）
app.post('/api/ontology-from-relationships', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '未上传文件' });
    if (!req.file.originalname.toLowerCase().endsWith('.csv')) {
      return res.status(400).json({ error: '仅支持 CSV 文件' });
    }

    const { ontologyName, confirmedRelationships } = req.body;
    if (!ontologyName || !ontologyName.trim()) {
      return res.status(400).json({ error: '请提供本体名称' });
    }

    // 保存上传的 CSV 文件
    const { filePath } = saveUploadedFile(req.file.buffer, req.file.originalname);

    // 解析关系元数据
    const parsed = await parseRelationshipCsv(filePath);

    // 创建新本体
    const now = new Date().toISOString();
    let prefix = ontologyName.trim().slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!prefix) prefix = 'ONT';
    const ontologyId = uuidv4();

    getDB().prepare(`INSERT INTO ontologies (id, name, prefix, namespace, description, version, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      ontologyId,
      ontologyName.trim(),
      prefix || 'ENT',
      `http://example.org/${encodeURIComponent(ontologyName.trim())}`,
      `从关系元数据 CSV 自动生成本体`,
      '1.0.0',
      now, now
    );

    // 创建概念（实体）—— 两遍扫描
    // 第一遍：收集所有父概念名称（可能不在实体列表中）
    const allParentConcepts = new Set();
    for (const entity of parsed.entities) {
      if (entity.parentConcept) {
        allParentConcepts.add(entity.parentConcept);
      }
    }

    const conceptIds = {};

    // 先创建父概念（作为顶级概念）
    for (const parentName of allParentConcepts) {
      // 如果父概念本身也是实体，跳过（后面会创建）
      if (parsed.entities.some(e => e.name === parentName)) continue;
      const conceptId = uuidv4();
      conceptIds[parentName] = conceptId;
      getDB().prepare(`INSERT INTO concepts (id, ontology_id, name, iri, label, comment, parent_id, icon, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        conceptId,
        ontologyId,
        parentName,
        `http://example.org/${encodeURIComponent(ontologyName.trim())}#${parentName}`,
        parentName,
        `自动生成的父概念（用于建立概念层级）`,
        null,
        '',
        now
      );
    }

    // 再创建实体概念（设置 parent_id）
    for (const entity of parsed.entities) {
      const conceptId = uuidv4();
      conceptIds[entity.name] = conceptId;
      // 查找父概念 ID
      let parentId = null;
      if (entity.parentConcept && conceptIds[entity.parentConcept]) {
        parentId = conceptIds[entity.parentConcept];
      }
      getDB().prepare(`INSERT INTO concepts (id, ontology_id, name, iri, label, comment, parent_id, icon, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        conceptId,
        ontologyId,
        entity.name,
        `http://example.org/${encodeURIComponent(ontologyName.trim())}#${entity.name}`,
        entity.name,
        `主题域: ${entity.domain.join(' > ')}`,
        parentId,
        '📦',
        now
      );
    }

    // 创建数据属性（使用解析器返回的 dataProperties，含数据类型和约束）
    let dataPropertyCount = 0;
    for (const dp of parsed.dataProperties) {
      const domainId = conceptIds[dp.conceptName];
      if (!domainId) continue;
      const propId = uuidv4();
      const constraintsJson = JSON.stringify(dp.constraints || {});
      getDB().prepare(`INSERT INTO data_properties (id, ontology_id, name, iri, comment, domain_id, data_type, constraints, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        propId,
        ontologyId,
        dp.name,
        `http://example.org/${encodeURIComponent(ontologyName.trim())}#${dp.name}`,
        `${dp.conceptName} 的属性`,
        domainId,
        dp.dataType || '字符串',
        constraintsJson,
        now
      );
      dataPropertyCount++;
    }

    // 创建关系属性（实体之间的关系）
    let relationshipCount = 0;

    // 解析用户确认的关系名称（如果有）
    let confirmedMap = {};
    if (confirmedRelationships) {
      try {
        const confirmed = JSON.parse(confirmedRelationships);
        if (Array.isArray(confirmed)) {
          confirmed.forEach(item => {
            if (item.id !== undefined && item.name) {
              confirmedMap[item.id] = item.name;
            }
          });
        }
      } catch (e) {
        console.warn('[本体生成] 解析确认关系名称失败:', e);
      }
    }

    // 从语义描述中提取关系动词的辅助函数
    const extractRelVerb = (description) => {
      if (!description) return null;
      const verbs = ['归属于', '关联到', '对应', '属于', '包含', '使用', '出发', '到达', '隶属', '购买', '拥有', '管理', '负责'];
      for (const verb of verbs) {
        if (description.includes(verb)) return verb;
      }
      return null;
    };

    for (let idx = 0; idx < parsed.relationships.length; idx++) {
      const rel = parsed.relationships[idx];
      const relId = uuidv4();
      const domainId = conceptIds[rel.sourceEntity];
      const rangeId = conceptIds[rel.targetEntity];

      // 关系名称优先级（简化逻辑）：
      // 1. 用户确认的名称（最高优先级）
      // 2. 从 col[14] 语义描述中提取动词
      // 3. 回退到 col[13] 五类关系的值
      let relName;
      if (confirmedMap[idx] !== undefined) {
        relName = confirmedMap[idx];
      } else if (rel.description) {
        const verb = extractRelVerb(rel.description);
        relName = verb || rel.type || '关联';
      } else {
        relName = rel.type || '关联';
      }

      const constraintsJson = JSON.stringify(rel.constraints || {});
      getDB().prepare(`INSERT INTO relationships (id, ontology_id, name, iri, comment, domain_id, range_id, characteristics, constraints, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        relId,
        ontologyId,
        relName,
        `http://example.org/${encodeURIComponent(ontologyName.trim())}#${relName}`,
        rel.description || `${rel.sourceEntity} 关联到 ${rel.targetEntity}`,
        domainId,
        rangeId,
        JSON.stringify([rel.cardinality, rel.type]),
        constraintsJson,
        now
      );
      relationshipCount++;
    }

    res.json({
      success: true,
      ontologyId,
      ontologyName: ontologyName.trim(),
      stats: {
        concepts: parsed.entities.length,
        dataProperties: dataPropertyCount,
        relationships: relationshipCount,
      },
    });
  } catch (err) {
    console.error('[关系CSV生成本体] 错误:', err);
    res.status(500).json({ error: `生成本体失败: ${err.message}` });
  }
});

// 异步启动：先初始化数据库，再启动 HTTP 服务
async function main() {
  await initDb();

  app.listen(PORT, () => {
    console.log(`\n  ╔══════════════════════════════════════╗`);
    console.log(`  ║   智识谱 Ontology Management  v1.0.0   ║`);
    console.log(`  ║   后端服务已启动（SQLite 持久化）    ║`);
    console.log(`  ║   http://localhost:${PORT}              ║`);
    console.log(`  ║   数据库: ${DB_PATH.padEnd(26)} ║`);
    console.log(`  ╚══════════════════════════════════════╝\n`);
  });
}

main().catch(err => {
  console.error('[启动失败]', err);
  process.exit(1);
});
