const fs = require('fs');
const csv = require('csv-parser');

/**
 * 关系元数据 CSV 解析器（v3 — 支持 TBox 约束）
 *
 * 每一行 = 一个概念的一个属性
 * 通过"属性类型"列区分数据属性和关系属性
 *
 * CSV 列结构（16列）：
 *  0: 一级主题域
 *  1: 二级主题域
 *  2: 三级主题域
 *  3: 业务对象
 *  4: 概念名称        ← 这个属性属于哪个概念
 *  5: 父概念          ← 上级概念（建立 subClassOf 层级）
 *  6: 属性类型        ← "数据属性" 或 "关系属性"
 *  7: 属性名称        ← 数据属性名 / 关系的触发字段
 *  8: 数据类型        ← 仅数据属性填（字符串/数字/日期/布尔）
 *  9: 目标概念        ← 仅关系属性填
 * 10: 关系类型        ← 仅关系属性填（关联/依赖等）
 * 11: 基数            ← 仅关系属性填（多对一/一对多/一对一/多对多）
 * 12: 语义关系        ← 仅关系属性填（自然语言描述）
 * 13: 关系特征        ← 可选
 * 14: 是否必填        ← "是" 或 "" （→ owl:minCardinality ≥ 1）
 * 15: 约束说明        ← 可选（如 ">=0", "枚举:男,女" 等）
 *
 * 基数 → OWL 基数映射：
 *  - "多对一" → maxCardinality=1（每个源实例最多关联1个目标）
 *  - "一对一" → maxCardinality=1
 *  - "一对多" → maxCardinality=-1（无限制）
 *  - "多对多" → maxCardinality=-1（无限制）
 */

async function parseRelationshipCsv(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];

    fs.createReadStream(filePath)
      .pipe(csv({
        headers: false,
        skipLines: 1
      }))
      .on('data', row => {
        // row is an object like {"0": "val", "1": "val", ...}
        // Convert to array explicitly by numeric keys to ensure correct order
        const values = [];
        for (let i = 0; i < 20; i++) {
          const key = String(i);
          if (row[key] !== undefined) {
            values.push(row[key].trim());
          } else {
            values.push('');
          }
        }
        rows.push(values);
      })
      .on('end', () => {
        try {
          const parsed = extractOntologyStructure(rows);
          resolve(parsed);
        } catch (err) {
          console.error('[CSV解析] extractOntologyStructure 错误:', err);
          reject(err);
        }
      })
      .on('error', reject);
  });
}

function extractOntologyStructure(rows) {
  // 概念：name -> { name, domain, parentConcept }
  const entityMap = new Map();
  // 数据属性：conceptName -> Set of { name, dataType }
  const dataPropertyMap = new Map();
  // 关系
  const relationships = [];

  for (const row of rows) {
    if (row.length < 12) continue;

    const domain1 = row[0];
    const domain2 = row[1];
    const domain3 = row[2];
    const businessObj = row[3];
    const conceptName = row[4];
    const parentConcept = row[5] || '';
    const propType = row[6];       // "数据属性" 或 "关系属性"
    const propName = row[7];
    const dataType = row[8];       // 字符串/数字/日期/布尔
    const targetConcept = row[9];
    const relType = row[10];
    const cardinality = row[11] || '多对一';
    const semanticDesc = row[12] || '';
    const relCharacteristics = row[13] || '';

    if (!conceptName) continue;

    // 注册概念
    if (!entityMap.has(conceptName)) {
      entityMap.set(conceptName, {
        name: conceptName,
        domain: [domain1, domain2, domain3].filter(Boolean),
        businessObject: businessObj,
        parentConcept: parentConcept
      });
    } else if (parentConcept && !entityMap.get(conceptName).parentConcept) {
      entityMap.get(conceptName).parentConcept = parentConcept;
    }

    if (propType === '数据属性') {
      // 数据属性
      if (!propName) continue;
      if (!dataPropertyMap.has(conceptName)) {
        dataPropertyMap.set(conceptName, new Map());
      }
      const dpMap = dataPropertyMap.get(conceptName);
      if (!dpMap.has(propName)) {
        // 解析约束：col[14]=是否必填, col[15]=约束说明
        const required = row[14] === '是' || row[14] === '必填';
        const constraintDesc = row[15] || '';
        const constraints = {
          required: required,
          minCardinality: required ? 1 : 0,
          maxCardinality: -1, // -1 表示无限制
          constraintDesc: constraintDesc
        };
        dpMap.set(propName, {
          name: propName,
          dataType: dataType || '字符串',
          conceptName: conceptName,
          constraints: constraints
        });
      }
    } else if (propType === '关系属性') {
      // 关系属性
      if (!targetConcept) continue;

      // 确保目标概念也被注册
      if (!entityMap.has(targetConcept)) {
        entityMap.set(targetConcept, {
          name: targetConcept,
          domain: [],
          businessObject: '',
          parentConcept: ''
        });
      }

      // 解析基数：col[11]
      // 业务基数 → OWL 基数映射：
      // - "一对一" → maxCardinality=1 (每个源最多关联1个目标)
      // - "多对一" → maxCardinality=1 (每个源最多关联1个目标)
      // - "一对多" → maxCardinality=-1 (每个源可关联多个目标)
      // - "多对多" → maxCardinality=-1 (每个源可关联多个目标)
      let maxCardinality = -1;
      if (cardinality === '一对一' || cardinality === '多对一') {
        maxCardinality = 1;
      }

      // 解析约束：col[14]=是否必填, col[15]=约束说明
      const required = row[14] === '是' || row[14] === '必填';
      const constraintDesc = row[15] || '';
      const constraints = {
        required: required,
        minCardinality: required ? 1 : 0,
        maxCardinality: maxCardinality,
        cardinality: cardinality,
        constraintDesc: constraintDesc
      };

      relationships.push({
        sourceEntity: conceptName,
        sourceAttribute: propName,
        targetEntity: targetConcept,
        targetAttribute: '',
        cardinality,
        type: relType || '关联',
        description: semanticDesc,
        characteristics: relCharacteristics,
        constraints: constraints
      });
    }
  }

  // 转换为数组
  const entities = Array.from(entityMap.values());
  const dataProperties = [];
  for (const [conceptName, dpMap] of dataPropertyMap) {
    for (const dp of dpMap.values()) {
      dataProperties.push(dp);
    }
  }

  return {
    entities,
    dataProperties,
    relationships,
    stats: {
      entityCount: entities.length,
      dataPropertyCount: dataProperties.length,
      relationshipCount: relationships.length,
    }
  };
}

module.exports = {
  parseRelationshipCsv
};
