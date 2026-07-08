/**
 * CSV 导入引擎 — 智识谱 MVP
 * 功能：CSV 上传 → Schema 推断 → 映射执行 → 写入本体
 */

const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { v4: uuidv4 } = require('uuid');

// ============================================================
// 目录初始化
// ============================================================
const RAW_DIR = path.join(__dirname, '..', '..', 'raw_files', 'csv');
if (!fs.existsSync(RAW_DIR)) {
  fs.mkdirSync(RAW_DIR, { recursive: true });
}

// ============================================================
// 1. 上传 CSV 文件
// ============================================================

/**
 * 保存上传的 CSV 文件并返回文件信息
 */
function saveUploadedFile(fileBuffer, originalName) {
  const fileId = uuidv4();
  const ext = path.extname(originalName) || '.csv';
  const fileName = `${fileId}${ext}`;
  const filePath = path.join(RAW_DIR, fileName);
  fs.writeFileSync(filePath, fileBuffer);
  return { id: fileId, name: originalName, filePath };
}

// ============================================================
// 2. Schema 推断
// ============================================================

/**
 * 从 CSV 文件采样推断 schema
 * 扫描前 100 行，自动识别每列的数据类型
 * @returns { schema, rowCount, preview }
 */
function inferSchema(filePath, sampleRows = 100) {
  return new Promise((resolve, reject) => {
    const columns = {};
    let rowCount = 0;
    const preview = [];
    let headers = [];

    // 读取文件内容，去除 BOM，写入临时文件再用 createReadStream 解析
    const raw = fs.readFileSync(filePath, 'utf-8');
    const content = raw.charCodeAt(0) === 0xFEFF ? raw.slice(1) : raw;
    const tmpPath = filePath + '.tmp_nobom.csv';
    fs.writeFileSync(tmpPath, content, 'utf-8');

    fs.createReadStream(tmpPath, { encoding: 'utf-8' })
      .pipe(csv())
      .on('headers', (hdrs) => {
        headers = hdrs.map(h => h.trim());
        headers.forEach(h => {
          columns[h] = { types: [], nulls: 0, samples: [] };
        });
      })
      .on('data', (row) => {
        if (rowCount < 5) preview.push({ ...row });
        if (rowCount >= sampleRows) return;
        rowCount++;
        for (const [key, val] of Object.entries(row)) {
          const col = columns[key];
          if (!col) continue;
          if (val === '' || val === null || val === undefined) {
            col.nulls++;
          } else {
            col.types.push(detectType(val));
            if (col.samples.length < 3) col.samples.push(val);
          }
        }
      })
      .on('end', () => {
        // 清理临时文件
        try { fs.unlinkSync(tmpPath); } catch (e) {}
        const schema = headers.map(name => {
          const info = columns[name];
          return {
            name,
            type: info.types.length > 0 ? majority(info.types) : 'string',
            nullable: info.nulls > 0,
            samples: info.samples,
          };
        });
        resolve({ schema, rowCount, preview });
      })
      .on('error', reject);
  });
}

/**
 * 检测单个值的数据类型
 */
function detectType(value) {
  if (typeof value !== 'string') {
    if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'float';
    if (typeof value === 'boolean') return 'boolean';
    return 'string';
  }
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return 'date';
  if (/^-?\d+$/.test(v)) return 'integer';
  if (/^-?\d+\.\d+$/.test(v)) return 'float';
  if (v === 'true' || v === 'false') return 'boolean';
  return 'string';
}

/**
 * 取数组中出现最多的类型
 */
function majority(types) {
  if (!types || types.length === 0) return 'string';
  const counts = {};
  types.forEach(t => { counts[t] = (counts[t] || 0) + 1; });
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

// ============================================================
// 3. 读取 CSV 文件全部行
// ============================================================

function readAllRows(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    // 读取文件内容，去除 BOM，写入临时文件再解析
    const raw = fs.readFileSync(filePath, 'utf-8');
    const content = raw.charCodeAt(0) === 0xFEFF ? raw.slice(1) : raw;
    const tmpPath = filePath + '.tmp_nobom.csv';
    fs.writeFileSync(tmpPath, content, 'utf-8');

    fs.createReadStream(tmpPath, { encoding: 'utf-8' })
      .pipe(csv())
      .on('data', row => rows.push(row))
      .on('end', () => {
        try { fs.unlinkSync(tmpPath); } catch (e) {}
        resolve(rows);
      })
      .on('error', (err) => {
        try { fs.unlinkSync(tmpPath); } catch (e) {}
        reject(err);
      });
  });
}

// ============================================================
// 4. 执行映射 → 写入本体
// ============================================================

/**
 * 执行 CSV 映射，将数据写入 ontology
 * @param {object} mapping - csv_mappings 行
 * @param {object} db - 数据库包装器（getDB() 返回值）
 * @returns { conceptId, instancesCreated, dataPropertiesCreated }
 */
async function executeMapping(mapping, db) {
  const columnMapping = JSON.parse(mapping.column_mapping);
  const upload = db.prepare('SELECT * FROM raw_uploads WHERE id = ?').get(mapping.upload_id);
  if (!upload) throw new Error('上传记录不存在');

  const rows = await readAllRows(upload.file_path);

  // —— 校验：CSV 不能为空 ——
  if (rows.length === 0) {
    throw new Error('CSV 文件没有数据行');
  }

  // —— 校验：实体标识列必须存在于 CSV 列名中 ——
  const csvColumns = Object.keys(rows[0]);
  if (!csvColumns.includes(mapping.entity_key_column)) {
    throw new Error(
      `实体标识列「${mapping.entity_key_column}」不存在于 CSV 中，` +
      `可用列名：${csvColumns.join('、')}`
    );
  }

  // —— 校验：映射中启用的列名必须存在于 CSV 列名中 ——
  const missingCols = columnMapping
    .filter(c => c.enabled)
    .map(c => c.column)
    .filter(col => !csvColumns.includes(col));
  if (missingCols.length > 0) {
    throw new Error(
      `以下映射列不存在于 CSV 中：${missingCols.join('、')}，` +
      `可用列名：${csvColumns.join('、')}`
    );
  }

  const now = new Date().toISOString();
  let conceptId = mapping.existing_concept_id || null;
  let instancesCreated = 0;
  let dataPropertiesCreated = 0;

  const tx = db.transaction(() => {
    // 1. 如果不是使用已有概念，则创建新概念 + 数据属性
    if (!conceptId) {
      conceptId = uuidv4();
      const conceptName = mapping.concept_name;
      db.prepare(`INSERT INTO concepts (id, ontology_id, name, iri, label, comment, parent_id, icon, created_at)
        VALUES (?, ?, ?, ?, ?, ?, NULL, '📌', ?)`).run(
        conceptId,
        mapping.ontology_id,
        conceptName,
        `http://example.org/enterprise#${encodeURIComponent(conceptName)}`,
        conceptName,
        `从 CSV「${upload.name}」导入`,
        now
      );

      // 2. 创建数据属性（仅新建概念模式）
      for (const col of columnMapping) {
        if (!col.enabled) continue;
        const dpId = uuidv4();
        const propName = col.propertyName || col.column;
        const dataType = col.dataType || '字符串';
        db.prepare(`INSERT INTO data_properties (id, ontology_id, name, iri, comment, domain_id, data_type, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
          dpId,
          mapping.ontology_id,
          propName,
          `http://example.org/enterprise#${encodeURIComponent(propName)}`,
          `从 CSV 列「${col.column}」映射`,
          conceptId,
          dataType,
          now
        );
        dataPropertiesCreated++;
      }
    }
    // 如果使用已有概念，跳过创建概念和数据属性，直接到步骤 3 创建实例

    // 3. 创建实例（每行一个）
    const enabledCols = columnMapping.filter(c => c.enabled);
    for (const row of rows) {
      const keyVal = row[mapping.entity_key_column];
      if (!keyVal || String(keyVal).trim() === '') continue;

      const properties = {};
      for (const col of enabledCols) {
        const val = row[col.column];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          properties[col.propertyName || col.column] = val;
        }
      }

      const instId = uuidv4();
      const safeKey = String(keyVal).replace(/[^a-zA-Z0-9一-龥_-]/g, '_');
      db.prepare(`INSERT INTO instances (id, ontology_id, concept_id, name, iri, properties, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        instId,
        mapping.ontology_id,
        conceptId,
        String(keyVal).trim(),
        `http://example.org/enterprise#${encodeURIComponent(mapping.concept_name)}_${safeKey}`,
        JSON.stringify(properties),
        now
      );
      instancesCreated++;
    }
  });

  tx();

  // 更新状态
  db.prepare("UPDATE raw_uploads SET status = 'mapped' WHERE id = ?").run(mapping.upload_id);
  db.prepare("UPDATE csv_mappings SET status = 'applied' WHERE id = ?").run(mapping.id);

  return { conceptId, instancesCreated, dataPropertiesCreated };
}

// ============================================================
// 智能图标分配（复用 index.js 中的逻辑）
// ============================================================
function assignIcon(label) {
  const iconMap = {
    '员工': '', '人员': '👤', '客户': '🤝',
    '部门': '🏢', '组织': '🏢',
    '项目': '📋', '任务': '📋',
    '产品': '📦', '商品': '📦',
    '航班': '✈️', '飞机': '✈️', '航线': '️',
    '订单': '', '合同': '📝',
    '设备': '⚙️', '机器': '⚙️',
  };
  for (const [key, icon] of Object.entries(iconMap)) {
    if (label.includes(key)) return icon;
  }
  return '';
}

module.exports = {
  saveUploadedFile,
  inferSchema,
  readAllRows,
  executeMapping,
  assignIcon,
  RAW_DIR,
};
