const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// ============================================================
// SQLite 持久化存储（sql.js —— 纯 JS 实现，无需编译工具）
// 生成的 .db 文件是标准 SQLite 格式，可用 DBeaver 直接打开
// ============================================================

const DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'zhishipu.db');

// 确保数据目录存在
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// 内部状态
let _db = null;

// 对外暴露的 getDB() —— 返回包装后的数据库接口（兼容 better-sqlite3 API）
function getDB() {
  if (!_db) throw new Error('数据库未初始化，请先调用 initDb()');
  return dbWrapper;
}

// ============================================================
// 自动持久化：每次写操作后自动保存到磁盘
// ============================================================
let _saveTimer = null;
function scheduleSave() {
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(saveToDisk, 50);
}
function saveToDisk() {
  if (!_db) return;
  try {
    const data = _db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  } catch (err) {
    console.error('[DB] 保存失败:', err.message);
  }
}

// ============================================================
// sql.js 语句包装器 —— 提供类似 better-sqlite3 的 API
// ============================================================
class Statement {
  constructor(sql) {
    this.sql = sql;
  }
  // 命名参数占位（当前实现未使用，保留兼容）
  _resolveParams(params) {
    return params;
  }
  run(...params) {
    _db.run(this.sql, this._resolveParams(params));
    scheduleSave();
    return { changes: _db.getRowsModified() };
  }
  get(...params) {
    const stmt = _db.prepare(this.sql);
    if (params.length > 0) stmt.bind(this._resolveParams(params));
    let result = null;
    if (stmt.step()) {
      result = stmt.getAsObject();
    }
    stmt.free();
    return result;
  }
  all(...params) {
    const stmt = _db.prepare(this.sql);
    stmt.bind(this._resolveParams(params));
    const results = [];
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
  }
}

// 数据库方法包装
const dbWrapper = {
  prepare(sql) {
    return new Statement(sql);
  },
  exec(sql) {
    _db.exec(sql);
    scheduleSave();
  },
  transaction(fn) {
    return (...args) => {
      _db.run('BEGIN TRANSACTION');
      try {
        const result = fn(...args);
        _db.run('COMMIT');
        scheduleSave();
        return result;
      } catch (err) {
        _db.run('ROLLBACK');
        throw err;
      }
    };
  },
};

// ============================================================
// 初始化（异步，需加载 WASM）
// ============================================================
async function initDb() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    _db = new SQL.Database(buffer);
    console.log(`[DB] 已加载数据库: ${DB_PATH}`);
  } else {
    _db = new SQL.Database();
    console.log(`[DB] 创建新数据库: ${DB_PATH}`);
  }

  // 建表
  _db.exec(`
    CREATE TABLE IF NOT EXISTS ontologies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      prefix TEXT,
      namespace TEXT,
      description TEXT,
      version TEXT DEFAULT '1.0.0',
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS concepts (
      id TEXT PRIMARY KEY,
      ontology_id TEXT NOT NULL,
      name TEXT NOT NULL,
      iri TEXT,
      label TEXT,
      comment TEXT,
      parent_id TEXT,
      icon TEXT DEFAULT '📌',
      created_at TEXT,
      FOREIGN KEY (ontology_id) REFERENCES ontologies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS relationships (
      id TEXT PRIMARY KEY,
      ontology_id TEXT NOT NULL,
      name TEXT NOT NULL,
      iri TEXT,
      comment TEXT,
      domain_id TEXT,
      range_id TEXT,
      characteristics TEXT DEFAULT '[]',
      created_at TEXT,
      FOREIGN KEY (ontology_id) REFERENCES ontologies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS data_properties (
      id TEXT PRIMARY KEY,
      ontology_id TEXT NOT NULL,
      name TEXT NOT NULL,
      iri TEXT,
      comment TEXT,
      domain_id TEXT,
      data_type TEXT DEFAULT '字符串',
      created_at TEXT,
      FOREIGN KEY (ontology_id) REFERENCES ontologies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS instances (
      id TEXT PRIMARY KEY,
      ontology_id TEXT NOT NULL,
      concept_id TEXT,
      name TEXT NOT NULL,
      iri TEXT,
      properties TEXT DEFAULT '{}',
      created_at TEXT,
      FOREIGN KEY (ontology_id) REFERENCES ontologies(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_concepts_ontology ON concepts(ontology_id);
    CREATE INDEX IF NOT EXISTS idx_concepts_parent ON concepts(parent_id);
    CREATE INDEX IF NOT EXISTS idx_relationships_ontology ON relationships(ontology_id);
    CREATE INDEX IF NOT EXISTS idx_data_properties_ontology ON data_properties(ontology_id);
    CREATE INDEX IF NOT EXISTS idx_instances_ontology ON instances(ontology_id);
    CREATE INDEX IF NOT EXISTS idx_instances_concept ON instances(concept_id);

    -- CSV 导入：上传记录
    CREATE TABLE IF NOT EXISTS raw_uploads (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      schema_json TEXT,
      row_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'uploaded',
      created_at TEXT
    );

    -- CSV 导入：映射配置
    CREATE TABLE IF NOT EXISTS csv_mappings (
      id TEXT PRIMARY KEY,
      upload_id TEXT NOT NULL,
      ontology_id TEXT NOT NULL,
      concept_name TEXT,
      existing_concept_id TEXT,
      entity_key_column TEXT NOT NULL,
      column_mapping TEXT NOT NULL,
      status TEXT DEFAULT 'draft',
      created_at TEXT,
      FOREIGN KEY (upload_id) REFERENCES raw_uploads(id),
      FOREIGN KEY (ontology_id) REFERENCES ontologies(id)
    );

    -- 公理表：存储 OWL 公理（inverseOf、equivalentClass、disjointWith）
    CREATE TABLE IF NOT EXISTS axioms (
      id TEXT PRIMARY KEY,
      ontology_id TEXT NOT NULL,
      axiom_type TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      object_id TEXT NOT NULL,
      created_at TEXT,
      FOREIGN KEY (ontology_id) REFERENCES ontologies(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_axioms_ontology ON axioms(ontology_id);
  `);

  // 为已存在的 csv_mappings 表添加 existing_concept_id 列（如果不存在）
  try {
    dbWrapper.prepare('ALTER TABLE csv_mappings ADD COLUMN existing_concept_id TEXT').run();
  } catch (e) {
    // 列已存在，忽略
  }
  // 将 concept_name 改为可空（兼容使用已有概念模式）
  try {
    dbWrapper.prepare('ALTER TABLE csv_mappings ADD COLUMN concept_name_nullable TEXT').run();
  } catch (e) {
    // 忽略
  }

  // 为 relationships 和 data_properties 表添加约束列（TBox 约束支持）
  try {
    dbWrapper.prepare('ALTER TABLE relationships ADD COLUMN constraints TEXT DEFAULT "{}"').run();
  } catch (e) {
    // 列已存在，忽略
  }
  try {
    dbWrapper.prepare('ALTER TABLE data_properties ADD COLUMN constraints TEXT DEFAULT "{}"').run();
  } catch (e) {
    // 列已存在，忽略
  }
  // 为 relationships 表添加 sub_property_id 列（支持 subPropertyOf 导出）
  try {
    dbWrapper.prepare('ALTER TABLE relationships ADD COLUMN sub_property_id TEXT').run();
  } catch (e) {
    // 列已存在，忽略
  }

  // 如果数据库为空，初始化示例数据
  const count = dbWrapper.prepare('SELECT COUNT(*) as c FROM ontologies').get().c;
  if (count === 0) {
    initSampleData();
  }

  // 启用外键约束
  _db.run('PRAGMA foreign_keys = ON');

  console.log(`[DB] 初始化完成`);
}

// ============================================================
// 初始化示例数据（仅当数据库为空时）
// ============================================================
function initSampleData() {
  const ontologyId = uuidv4();
  const now = new Date().toISOString();

  dbWrapper.prepare(`INSERT INTO ontologies (id, name, prefix, namespace, description, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    ontologyId, '企业管理本体', 'ent', 'http://example.org/enterprise#',
    '面向企业知识管理的本体模型，涵盖组织架构、业务流程、资源管理等核心概念。',
    '1.0.0', now, now
  );

  // 概念
  const conceptDefs = [
    { name: '员工', label: '员工', comment: '企业中的工作人员', parent: null, icon: '👤' },
    { name: '部门', label: '部门', comment: '企业的组织单元', parent: null, icon: '🏢' },
    { name: '项目', label: '项目', comment: '企业执行的业务项目', parent: null, icon: '📋' },
    { name: '产品', label: '产品', comment: '企业生产的产品或服务', parent: null, icon: '📦' },
    { name: '客户', label: '客户', comment: '企业的客户对象', parent: null, icon: '🤝' },
    { name: '管理层', label: '管理层', comment: '企业的高级管理人员', parent: '员工', icon: '👔' },
    { name: '技术人员', label: '技术人员', comment: '从事技术研发的员工', parent: '员工', icon: '💻' },
    { name: '销售人员', label: '销售人员', comment: '从事市场销售的员工', parent: '员工', icon: '📊' },
    { name: '研发部门', label: '研发部门', comment: '负责产品研发的部门', parent: '部门', icon: '🔬' },
    { name: '市场部门', label: '市场部门', comment: '负责市场营销的部门', parent: '部门', icon: '📢' },
    { name: '软件产品', label: '软件产品', comment: '软件类产品', parent: '产品', icon: '💿' },
    { name: '硬件产品', label: '硬件产品', comment: '硬件类产品', parent: '产品', icon: '🖥️' },
  ];

  const conceptIds = {};
  conceptDefs.forEach(def => {
    const id = uuidv4();
    conceptIds[def.name] = id;
    const parentId = def.parent ? conceptIds[def.parent] || null : null;
    dbWrapper.prepare(`INSERT INTO concepts (id, ontology_id, name, iri, label, comment, parent_id, icon, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, ontologyId, def.name,
      `http://example.org/enterprise#${def.name}`,
      def.label, def.comment, parentId, def.icon, now
    );
  });

  // 关系属性
  const relDefs = [
    { name: '所属部门', domain: '员工', range: '部门', comment: '员工所属的组织部门' },
    { name: '参与项目', domain: '员工', range: '项目', comment: '员工参与的项目' },
    { name: '负责项目', domain: '管理层', range: '项目', comment: '管理层负责的项目' },
    { name: '开发产品', domain: '研发部门', range: '产品', comment: '研发部门开发的产品' },
    { name: '服务客户', domain: '销售人员', range: '客户', comment: '销售人员服务的客户' },
    { name: '上级主管', domain: '员工', range: '管理层', comment: '员工的上级主管' },
    { name: '包含子部门', domain: '部门', range: '部门', comment: '部门包含的子部门' },
    { name: '购买产品', domain: '客户', range: '产品', comment: '客户购买的产品' },
  ];

  relDefs.forEach(def => {
    dbWrapper.prepare(`INSERT INTO relationships (id, ontology_id, name, iri, comment, domain_id, range_id, characteristics, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      uuidv4(), ontologyId, def.name,
      `http://example.org/enterprise#${def.name}`,
      def.comment,
      conceptIds[def.domain] || null,
      conceptIds[def.range] || null,
      '[]', now
    );
  });

  // 数据属性
  const dpDefs = [
    { name: '姓名', domain: '员工', dataType: '字符串', comment: '员工的真实姓名' },
    { name: '工号', domain: '员工', dataType: '字符串', comment: '员工的唯一工号' },
    { name: '入职日期', domain: '员工', dataType: '日期', comment: '员工入职的日期' },
    { name: '部门名称', domain: '部门', dataType: '字符串', comment: '部门的正式名称' },
    { name: '部门编码', domain: '部门', dataType: '字符串', comment: '部门的编码' },
    { name: '项目名称', domain: '项目', dataType: '字符串', comment: '项目的名称' },
    { name: '项目预算', domain: '项目', dataType: '数值', comment: '项目的预算金额（万元）' },
    { name: '产品价格', domain: '产品', dataType: '数值', comment: '产品的销售价格（元）' },
    { name: '产品名称', domain: '产品', dataType: '字符串', comment: '产品的名称' },
    { name: '客户名称', domain: '客户', dataType: '字符串', comment: '客户的名称' },
    { name: '客户等级', domain: '客户', dataType: '字符串', comment: '客户的等级（VIP/普通）' },
  ];

  dpDefs.forEach(def => {
    dbWrapper.prepare(`INSERT INTO data_properties (id, ontology_id, name, iri, comment, domain_id, data_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      uuidv4(), ontologyId, def.name,
      `http://example.org/enterprise#${def.name}`,
      def.comment,
      conceptIds[def.domain] || null,
      def.dataType, now
    );
  });

  // 实例
  const instDefs = [
    { concept: '员工', name: '张三', properties: { '姓名': '张三', '工号': 'EMP001', '入职日期': '2020-03-15' } },
    { concept: '员工', name: '李四', properties: { '姓名': '李四', '工号': 'EMP002', '入职日期': '2021-07-01' } },
    { concept: '管理层', name: '王总', properties: { '姓名': '王总', '工号': 'EMP000', '入职日期': '2015-01-01' } },
    { concept: '技术人员', name: '赵工', properties: { '姓名': '赵工', '工号': 'EMP003', '入职日期': '2022-02-20' } },
    { concept: '部门', name: '技术研发部', properties: { '部门名称': '技术研发部', '部门编码': 'DEPT-RD' } },
    { concept: '部门', name: '市场营销部', properties: { '部门名称': '市场营销部', '部门编码': 'DEPT-MKT' } },
    { concept: '项目', name: '智识谱平台', properties: { '项目名称': '智识谱平台', '项目预算': 500 } },
    { concept: '产品', name: '智识谱V1.0', properties: { '产品名称': '智识谱V1.0', '产品价格': 98000 } },
    { concept: '客户', name: '华为技术', properties: { '客户名称': '华为技术有限公司', '客户等级': 'VIP' } },
  ];

  instDefs.forEach(def => {
    dbWrapper.prepare(`INSERT INTO instances (id, ontology_id, concept_id, name, iri, properties, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      uuidv4(), ontologyId,
      conceptIds[def.concept] || null,
      def.name,
      `http://example.org/enterprise#inst_${def.name}`,
      JSON.stringify(def.properties), now
    );
  });

  console.log(`[DB] 已初始化示例本体数据（${conceptDefs.length} 概念, ${relDefs.length} 关系, ${dpDefs.length} 数据属性, ${instDefs.length} 实例）`);
  saveToDisk();
}

module.exports = {
  initDb,
  getDB,
  DB_PATH,
  rowToOntology,
  rowToConcept,
  rowToRelationship,
  rowToDataProperty,
  rowToInstance,
  rowToAxiom,
};

// ============================================================
// 行 → API 对象 转换（保持前端兼容）
// ============================================================
function rowToOntology(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    namespace: row.namespace,
    description: row.description,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToConcept(row) {
  if (!row) return null;
  return {
    id: row.id,
    ontologyId: row.ontology_id,
    name: row.name,
    iri: row.iri,
    label: row.label,
    comment: row.comment || '',
    parentId: row.parent_id,
    icon: row.icon || '📌',
    createdAt: row.created_at,
  };
}

function rowToRelationship(row) {
  if (!row) return null;
  let chars = [];
  try { chars = JSON.parse(row.characteristics || '[]'); } catch (e) {}
  let constraints = {};
  try { constraints = JSON.parse(row.constraints || '{}'); } catch (e) {}
  return {
    id: row.id,
    ontologyId: row.ontology_id,
    name: row.name,
    iri: row.iri,
    comment: row.comment || '',
    domainId: row.domain_id,
    rangeId: row.range_id,
    characteristics: chars,
    constraints: constraints,
    subPropertyId: row.sub_property_id || null,
    createdAt: row.created_at,
  };
}

function rowToDataProperty(row) {
  if (!row) return null;
  let constraints = {};
  try { constraints = JSON.parse(row.constraints || '{}'); } catch (e) {}
  return {
    id: row.id,
    ontologyId: row.ontology_id,
    name: row.name,
    iri: row.iri,
    comment: row.comment || '',
    domainId: row.domain_id,
    dataType: row.data_type || '字符串',
    constraints: constraints,
    createdAt: row.created_at,
  };
}

function rowToInstance(row) {
  if (!row) return null;
  let props = {};
  try { props = JSON.parse(row.properties || '{}'); } catch (e) {}
  return {
    id: row.id,
    ontologyId: row.ontology_id,
    conceptId: row.concept_id,
    name: row.name,
    iri: row.iri,
    properties: props,
    createdAt: row.created_at,
  };
}

function rowToAxiom(row) {
  if (!row) return null;
  return {
    id: row.id,
    ontologyId: row.ontology_id,
    axiomType: row.axiom_type,
    subjectId: row.subject_id,
    objectId: row.object_id,
    createdAt: row.created_at,
  };
}
