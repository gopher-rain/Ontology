import type { Ontology, OntologyClass, Relation, Property, Instance, ActionType, InferenceRule, GraphState } from '@/types'
import dagre from 'dagre'
import { forceSimulation, forceLink, forceManyBody, forceCenter, forceCollide } from 'd3-force'

// ============================================================
// Dolphin Scheduler/SeaTunnel 本体
// ============================================================

const ONTOLOGY_ID = 'dolphin'

// === 本体定义 ===

export const dolphinOntology: Ontology = {
  id: ONTOLOGY_ID,
  name: 'Dolphin Scheduler / SeaTunnel',
  description: '覆盖 Apache Dolphin Scheduler 任务编排与 SeaTunnel ETL 数据同步的企业级知识本体，支持 SeaTunnel 连接器管理、任务类型定义、执行引擎配置、有效组合校验及 HOCON 配置模板生成',
  version: '1.0.0',
  status: 'published',
  icon: 'Ship',
  color: '#3b82f6',
  guide: '本本体覆盖 Dolphin Scheduler 任务类型（Spark/Shell/SQL/Python/DataX/SeaTunnel）和 SeaTunnel ETL 组件（Source/Sink/Transform）的全生命周期管理。操作时需遵循连接器-引擎兼容性约束和有效组合规则。',
  categories: [
    { name: 'task', label: '任务类型', color: '#f97316' },
    { name: 'connector', label: '连接器', color: '#22c55e' },
    { name: 'transform', label: '转换器', color: '#a855f7' },
    { name: 'engine', label: '执行引擎', color: '#3b82f6' },
    { name: 'mode-deploy', label: '模式与部署', color: '#eab308' },
    { name: 'datasource', label: '数据源', color: '#06b6d4' },
    { name: 'combination', label: '有效组合', color: '#ec4899' },
  ],
  createdAt: '2026-06-01',
  updatedAt: '2026-07-03',
}

// ============================================================
// Class 数据 (27 个类 — 移除无用的 dp-DataSource 空基类)
// ============================================================

const dolphinClassesRaw: Omit<OntologyClass, 'isDeprecated' | 'disjointClassIds' | 'equivalentClassIds' | 'disjointUnionOf' | 'hasKey' | 'createdAt' | 'updatedAt'>[] = [
  // ── SeaTunnel 组件 ──
  {
    id: 'dp-SeaTunnelComponent', ontologyId: ONTOLOGY_ID,
    name: 'SeaTunnelComponent', label: 'SeaTunnel组件',
    description: 'SeaTunnel ETL 组件的抽象基类，定义所有连接器和转换器共有的属性和行为，包括所属任务类型、支持引擎和执行模式',
    icon: 'Box', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },
  {
    id: 'dp-SourceConnector', ontologyId: ONTOLOGY_ID,
    name: 'SourceConnector', label: '源连接器',
    description: 'SeaTunnel 源连接器基类，负责从外部数据源读取数据，支持 Kafka、MySQL（批量/CDC）、Oracle 等数据源',
    icon: 'ArrowDownFromLine', iconColor: '#4ade80', properties: [], parentClassId: 'dp-SeaTunnelComponent',
  },
  {
    id: 'dp-SinkConnector', ontologyId: ONTOLOGY_ID,
    name: 'SinkConnector', label: '目标连接器',
    description: 'SeaTunnel 目标连接器基类，负责将数据写入外部存储，支持 Doris、Oracle 等目标端',
    icon: 'ArrowUpFromLine', iconColor: '#22c55e', properties: [], parentClassId: 'dp-SeaTunnelComponent',
  },
  {
    id: 'dp-Transform', ontologyId: ONTOLOGY_ID,
    name: 'Transform', label: '转换器',
    description: 'SeaTunnel 转换器基类，在数据从 Source 到 Sink 的过程中执行字段映射、过滤、替换、拆分、SQL 转换等数据加工操作',
    icon: 'Shuffle', iconColor: '#a855f7', properties: [], parentClassId: 'dp-SeaTunnelComponent',
  },
  {
    id: 'dp-KafkaSource', ontologyId: ONTOLOGY_ID,
    name: 'KafkaSource', label: 'Kafka源',
    description: 'Kafka 源连接器，从 Kafka 主题消费数据，支持从最早/最新偏移量消费，兼容 Debezium JSON 格式变更数据捕获',
    icon: 'MessageCircle', iconColor: '#4ade80', properties: [], parentClassId: 'dp-SourceConnector',
  },
  {
    id: 'dp-MysqlBatchSource', ontologyId: ONTOLOGY_ID,
    name: 'MysqlBatchSource', label: 'MySQL批量源',
    description: 'MySQL 批量源连接器，通过 JDBC 驱动批量查询 MySQL 数据库并将结果集导入 SeaTunnel 管道',
    icon: 'Database', iconColor: '#4ade80', properties: [], parentClassId: 'dp-SourceConnector',
  },
  {
    id: 'dp-MysqlCdcSource', ontologyId: ONTOLOGY_ID,
    name: 'MysqlCdcSource', label: 'MySQL CDC源',
    description: 'MySQL CDC 源连接器，通过 MySQL Binary Log 实时捕获数据库变更事件，支持全量+增量数据同步',
    icon: 'Radio', iconColor: '#4ade80', properties: [], parentClassId: 'dp-SourceConnector',
  },
  {
    id: 'dp-OracleSource', ontologyId: ONTOLOGY_ID,
    name: 'OracleSource', label: 'Oracle源',
    description: 'Oracle 源连接器，通过 JDBC 驱动查询 Oracle 数据库，支持自定义查询语句和分区读取',
    icon: 'Database', iconColor: '#4ade80', properties: [], parentClassId: 'dp-SourceConnector',
  },
  {
    id: 'dp-DorisSink', ontologyId: ONTOLOGY_ID,
    name: 'DorisSink', label: 'Doris目标',
    description: 'Apache Doris 目标连接器，通过 Stream Load 机制将数据批量/实时写入 Doris 表，支持 2PC 事务和 schema 自动映射',
    icon: 'Table', iconColor: '#22c55e', properties: [], parentClassId: 'dp-SinkConnector',
  },
  {
    id: 'dp-OracleSink', ontologyId: ONTOLOGY_ID,
    name: 'OracleSink', label: 'Oracle目标',
    description: 'Oracle 目标连接器，通过 JDBC 写入 Oracle 数据库表，支持自动建表和主键去重',
    icon: 'Database', iconColor: '#22c55e', properties: [], parentClassId: 'dp-SinkConnector',
  },
  {
    id: 'dp-CopyTransform', ontologyId: ONTOLOGY_ID,
    name: 'CopyTransform', label: '复制转换',
    description: '字段复制转换器，将输入中的指定字段复制到输出中，可选择字段子集复制用于后续转换',
    icon: 'Copy', iconColor: '#c084fc', properties: [], parentClassId: 'dp-Transform',
  },
  {
    id: 'dp-FieldMapperTransform', ontologyId: ONTOLOGY_ID,
    name: 'FieldMapperTransform', label: '字段映射',
    description: '字段映射转换器，将输入字段名映射为新的输出字段名，用于异构数据源之间的字段对齐',
    icon: 'ArrowLeftRight', iconColor: '#c084fc', properties: [], parentClassId: 'dp-Transform',
  },
  {
    id: 'dp-FilterTransform', ontologyId: ONTOLOGY_ID,
    name: 'FilterTransform', label: '过滤转换',
    description: '字段过滤转换器，从输入数据中选择指定字段进入输出，用于裁剪不需要的数据列',
    icon: 'Filter', iconColor: '#c084fc', properties: [], parentClassId: 'dp-Transform',
  },
  {
    id: 'dp-ReplaceTransform', ontologyId: ONTOLOGY_ID,
    name: 'ReplaceTransform', label: '替换转换',
    description: '字符串替换转换器，对指定字段执行正则/普通字符串替换，用于数据清洗和标准化',
    icon: 'Replace', iconColor: '#c084fc', properties: [], parentClassId: 'dp-Transform',
  },
  {
    id: 'dp-SplitTransform', ontologyId: ONTOLOGY_ID,
    name: 'SplitTransform', label: '拆分转换',
    description: '字段拆分转换器，按分隔符将字段拆分为多个输出字段，用于解析复合字段数据',
    icon: 'Split', iconColor: '#c084fc', properties: [], parentClassId: 'dp-Transform',
  },
  {
    id: 'dp-SqlTransform', ontologyId: ONTOLOGY_ID,
    name: 'SqlTransform', label: 'SQL转换',
    description: 'SQL 转换器，使用标准 SQL 对输入数据执行查询、聚合和过滤操作，支持复杂的多字段计算逻辑',
    icon: 'FileCode', iconColor: '#c084fc', properties: [], parentClassId: 'dp-Transform',
  },

  // ── 任务类型 ──
  {
    id: 'dp-TaskType', ontologyId: ONTOLOGY_ID,
    name: 'TaskType', label: '任务类型',
    description: 'Dolphin Scheduler 任务类型基类，定义所有任务类型共有的属性，包括名称、描述、超时设置和重试策略',
    icon: 'ClipboardList', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'dp-SeaTunnelTask', ontologyId: ONTOLOGY_ID,
    name: 'SeaTunnelTask', label: 'SeaTunnel任务',
    description: 'SeaTunnel 同步任务，使用 HOCON 配置文件定义 Source → Transform → Sink 的数据管道，运行在 Flink/Spark/Zeta 引擎上',
    icon: 'Ship', iconColor: '#fb923c', properties: [], parentClassId: 'dp-TaskType',
  },
  {
    id: 'dp-SparkTask', ontologyId: ONTOLOGY_ID,
    name: 'SparkTask', label: 'Spark任务',
    description: 'Apache Spark 计算任务，提交 Spark 应用程序到集群执行，支持 client/cluster 部署模式和多种资源配置',
    icon: 'Sparkles', iconColor: '#fb923c', properties: [], parentClassId: 'dp-TaskType',
  },
  {
    id: 'dp-ShellTask', ontologyId: ONTOLOGY_ID,
    name: 'ShellTask', label: 'Shell任务',
    description: 'Shell 脚本任务，在调度节点上执行自定义 Shell 脚本，支持 sh/bash 等多种 Shell 环境',
    icon: 'Terminal', iconColor: '#fb923c', properties: [], parentClassId: 'dp-TaskType',
  },
  {
    id: 'dp-PythonTask', ontologyId: ONTOLOGY_ID,
    name: 'PythonTask', label: 'Python任务',
    description: 'Python 脚本任务，在调度节点上执行自定义 Python 脚本，用于数据预处理和后处理逻辑',
    icon: 'FileCode', iconColor: '#fb923c', properties: [], parentClassId: 'dp-TaskType',
  },
  {
    id: 'dp-SqlTask', ontologyId: ONTOLOGY_ID,
    name: 'SqlTask', label: 'SQL任务',
    description: 'SQL 查询任务，对指定的数据源执行 SQL 查询或 DML 操作，支持多数据源和后置处理',
    icon: 'FileJson', iconColor: '#fb923c', properties: [], parentClassId: 'dp-TaskType',
  },
  {
    id: 'dp-DataXTask', ontologyId: ONTOLOGY_ID,
    name: 'DataXTask', label: 'DataX任务',
    description: 'DataX 数据同步任务，使用阿里 DataX 引擎执行异构数据源之间的离线批量数据同步',
    icon: 'ArrowRightLeft', iconColor: '#fb923c', properties: [], parentClassId: 'dp-TaskType',
  },

  // ── 执行引擎 ──
  {
    id: 'dp-ExecutionEngine', ontologyId: ONTOLOGY_ID,
    name: 'ExecutionEngine', label: '执行引擎',
    description: 'SeaTunnel 执行引擎基类，定义引擎名称、版本和运行模式等通用属性',
    icon: 'Cpu', iconColor: '#3b82f6', properties: [], parentClassId: undefined,
  },
  {
    id: 'dp-FlinkEngine', ontologyId: ONTOLOGY_ID,
    name: 'FlinkEngine', label: 'Flink引擎',
    description: 'Apache Flink 流批一体执行引擎，支持 SeaTunnel 的流处理和批处理模式，提供 exactly-once 语义保证',
    icon: 'Cpu', iconColor: '#60a5fa', properties: [], parentClassId: 'dp-ExecutionEngine',
  },
  {
    id: 'dp-SparkEngine', ontologyId: ONTOLOGY_ID,
    name: 'SparkEngine', label: 'Spark引擎',
    description: 'Apache Spark 分布式计算引擎，支持 SeaTunnel 的批处理模式，适合大规模离线数据处理场景',
    icon: 'Cpu', iconColor: '#60a5fa', properties: [], parentClassId: 'dp-ExecutionEngine',
  },
  {
    id: 'dp-ZetaEngine', ontologyId: ONTOLOGY_ID,
    name: 'ZetaEngine', label: 'Zeta引擎',
    description: 'SeaTunnel Zeta 原生引擎，为 SeaTunnel 设计的轻量级流批一体执行引擎，无需额外依赖即可独立运行',
    icon: 'Cpu', iconColor: '#60a5fa', properties: [], parentClassId: 'dp-ExecutionEngine',
  },

  // ── 模式与数据源 ──
  {
    id: 'dp-ExecutionMode', ontologyId: ONTOLOGY_ID,
    name: 'ExecutionMode', label: '执行模式',
    description: 'SeaTunnel 执行模式，包括批处理（BATCH）和流处理（STREAMING）两种运行模式',
    icon: 'Play', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'dp-DeployMode', ontologyId: ONTOLOGY_ID,
    name: 'DeployMode', label: '部署模式',
    description: 'Spark 任务部署模式，包括 local（本地运行）、client（客户端模式）和 cluster（集群模式）',
    icon: 'Rocket', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'dp-DolphinDataSource', ontologyId: ONTOLOGY_ID,
    name: 'DolphinDataSource', label: '数据源',
    description: 'Dolphin Scheduler 注册的数据源定义，包括 MySQL、Oracle、PostgreSQL、Doris 等类型，是任务配置中数据源的引用实体',
    icon: 'Database', iconColor: '#06b6d4', properties: [], parentClassId: undefined,
  },
  {
    id: 'dp-ValidCombination', ontologyId: ONTOLOGY_ID,
    name: 'ValidCombination', label: '有效组合',
    description: 'SeaTunnel 源连接器、转换器、目标连接器、执行引擎和执行模式的有效组合约束，用于校验任务配置的合法性',
    icon: 'CheckCircle', iconColor: '#ec4899', properties: [], parentClassId: undefined,
  },
]

// ============================================================
// Property 数据 (约 110 个属性)
// ============================================================

function mp(
  id: string, name: string, description: string,
  dataType: Property['dataType'],
  bindings: { classId: string; required: boolean; defaultValue?: string }[],
): Property {
  return {
    id, ontologyId: ONTOLOGY_ID, name, description, dataType,
    bindings: bindings.map((b) => ({ ...b, required: b.required })),
  }
}

function sp(
  id: string, name: string, description: string,
  dataType: Property['dataType'], classId: string, required: boolean, defaultValue?: string,
): Property {
  return mp(id, name, description, dataType, [{ classId, required, defaultValue }])
}

const dolphinProperties: Property[] = [
  // ── 任务通用属性 ──
  mp('dp-prop-1', '任务名称', 'Dolphin Scheduler 任务节点名称', 'text', [
    { classId: 'dp-TaskType', required: true },
    { classId: 'dp-SeaTunnelTask', required: true },
    { classId: 'dp-SparkTask', required: true },
    { classId: 'dp-ShellTask', required: true },
    { classId: 'dp-PythonTask', required: true },
    { classId: 'dp-SqlTask', required: true },
    { classId: 'dp-DataXTask', required: true },
  ]),
  mp('dp-prop-2', '任务描述', '任务节点的详细描述信息', 'text', [
    { classId: 'dp-TaskType', required: false },
    { classId: 'dp-ExecutionEngine', required: false },
    { classId: 'dp-SeaTunnelComponent', required: false },
  ]),
  sp('dp-prop-3', '任务优先级', '任务优先级：HIGHEST/HIGH/MEDIUM/LOW/LOWEST', 'text', 'dp-TaskType', false),
  sp('dp-prop-4', '超时时间', '任务超时时间（分钟），超时自动告警', 'integer', 'dp-TaskType', false),
  sp('dp-prop-5', '失败重试次数', '任务失败后最大重试次数', 'integer', 'dp-TaskType', false),
  sp('dp-prop-6', '失败重试间隔', '任务失败重试间隔时间（分钟）', 'integer', 'dp-TaskType', false),
  sp('dp-prop-7', '任务CPU配额', '任务分配的 CPU 配额', 'integer', 'dp-TaskType', false),
  sp('dp-prop-8', '任务内存上限', '任务最大内存限制（MB）', 'integer', 'dp-TaskType', false),
  sp('dp-prop-9', 'Worker分组', '任务指定的 Worker 分组名称', 'text', 'dp-TaskType', false),
  sp('dp-prop-10', '环境编码', '任务执行环境编码，关联环境管理配置', 'integer', 'dp-TaskType', false),
  sp('dp-prop-97', '延迟执行时间', '任务延迟执行时间（分钟）', 'integer', 'dp-TaskType', false),

  // ── SeaTunnel 任务 ──
  sp('dp-prop-11', 'SeaTunnel版本', 'SeaTunnel 引擎版本号', 'text', 'dp-SeaTunnelTask', false),
  sp('dp-prop-12', 'SeaTunnel部署模式', 'SeaTunnel 集群部署模式：yarn/kubernetes/local', 'text', 'dp-SeaTunnelTask', false),
  sp('dp-prop-13', 'Master地址', 'SeaTunnel 集群 Master 服务地址', 'text', 'dp-SeaTunnelTask', false),
  sp('dp-prop-14', '程序类型', 'SeaTunnel 程序类型：SEATUNNEL/FLINK/SPARK', 'text', 'dp-SeaTunnelTask', false),
  sp('dp-prop-15', '启动脚本', 'SeaTunnel 启动脚本路径', 'text', 'dp-SeaTunnelTask', false),
  sp('dp-prop-98', 'HOCON配置模板', 'SeaTunnel 组件的 HOCON 格式配置文件模板', 'text', 'dp-SeaTunnelTask', false),

  // ── Spark 任务 ──
  sp('dp-prop-16', 'Spark主类', 'Spark 应用程序主类全限定名', 'text', 'dp-SparkTask', true),
  sp('dp-prop-17', 'Spark主JAR', 'Spark 应用程序主 JAR 包路径', 'text', 'dp-SparkTask', true),
  sp('dp-prop-18', 'Spark部署模式', 'Spark 部署模式：client/cluster', 'text', 'dp-SparkTask', true),
  sp('dp-prop-19', 'Spark Master', 'Spark Master URL，如 spark://host:7077', 'text', 'dp-SparkTask', true),
  sp('dp-prop-20', '应用参数', 'Spark 应用程序命令行参数', 'text', 'dp-SparkTask', false),
  sp('dp-prop-21', '应用名称', 'Spark 应用程序名称', 'text', 'dp-SparkTask', false),
  sp('dp-prop-22', 'Driver核数', 'Spark Driver 分配的 CPU 核心数', 'integer', 'dp-SparkTask', false),
  sp('dp-prop-23', 'Driver内存', 'Spark Driver 分配的内存大小（GB）', 'text', 'dp-SparkTask', false),
  sp('dp-prop-24', 'Executor核数', '每个 Spark Executor 分配的 CPU 核心数', 'integer', 'dp-SparkTask', false),
  sp('dp-prop-25', 'Executor内存', '每个 Spark Executor 分配的内存大小（GB）', 'text', 'dp-SparkTask', false),
  sp('dp-prop-26', 'Executor数量', 'Spark Executor 数量', 'integer', 'dp-SparkTask', false),

  // ── Shell 任务 ──
  sp('dp-prop-27', 'Shell脚本', 'Shell 脚本原始内容', 'text', 'dp-ShellTask', true),
  sp('dp-prop-28', 'Shell类型', 'Shell 环境类型：sh/bash/zsh', 'text', 'dp-ShellTask', false),

  // ── Python 任务 ──
  sp('dp-prop-29', 'Python脚本', 'Python 脚本原始内容', 'text', 'dp-PythonTask', true),

  // ── SQL 任务 ──
  sp('dp-prop-30', 'SQL内容', 'SQL 查询/ DML 语句内容', 'text', 'dp-SqlTask', true),
  sp('dp-prop-31', '数据源名称', 'Dolphin Scheduler 中注册的数据源名称', 'text', 'dp-SqlTask', true),
  sp('dp-prop-32', '数据库类型', 'SQL 任务数据库类型：MySQL/PostgreSQL/Oracle/SQL Server', 'text', 'dp-SqlTask', false),
  sp('dp-prop-33', '前置SQL', 'SQL 任务执行前的预处理语句', 'text', 'dp-SqlTask', false),
  sp('dp-prop-34', '后置SQL', 'SQL 任务执行后的清理语句', 'text', 'dp-SqlTask', false),
  sp('dp-prop-35', '收件人', 'SQL 任务结果邮件通知收件人', 'text', 'dp-SqlTask', false),
  sp('dp-prop-36', '抄送人', 'SQL 任务结果邮件通知抄送人', 'text', 'dp-SqlTask', false),
  sp('dp-prop-37', '显示类型', 'SQL 结果展示类型：TABLE/HTML/ATTACHMENT', 'text', 'dp-SqlTask', false),
  sp('dp-prop-38', 'SQL标题', 'SQL 任务结果邮件标题', 'text', 'dp-SqlTask', false),
  sp('dp-prop-39', 'SQL类型', 'SQL 语句类型：QUERY/DML', 'text', 'dp-SqlTask', false),
  sp('dp-prop-40', 'UDF函数', 'SQL 任务使用的自定义 UDF 函数', 'text', 'dp-SqlTask', false),

  // ── DataX 任务 ──
  sp('dp-prop-41', '源数据源类型', 'DataX 源数据源类型，如 MySQL/PostgreSQL/Oracle', 'text', 'dp-DataXTask', true),
  sp('dp-prop-42', '源数据源', 'DataX 源数据源名称', 'text', 'dp-DataXTask', true),
  sp('dp-prop-43', '目标数据源类型', 'DataX 目标数据源类型，如 MySQL/Oracle/HDFS', 'text', 'dp-DataXTask', true),
  sp('dp-prop-44', '目标数据源', 'DataX 目标数据源名称', 'text', 'dp-DataXTask', true),
  mp('dp-prop-99', 'DataX自定义配置标记', 'DataX 自定义配置启用标记（0/1）', 'integer', [
    { classId: 'dp-DataXTask', required: false },
  ]),
  sp('dp-prop-46', '作业限速(字节)', 'DataX 作业字节限速（bytes/s）', 'integer', 'dp-DataXTask', false),
  sp('dp-prop-47', '作业限速(记录)', 'DataX 作业记录限速（条/s）', 'integer', 'dp-DataXTask', false),
  sp('dp-prop-48', 'JSON配置', 'DataX JSON 配置文件内容', 'text', 'dp-DataXTask', false),
  sp('dp-prop-100', 'DataX自定义参数', 'DataX 自定义扩展参数配置', 'text', 'dp-DataXTask', false),
  sp('dp-prop-101', 'DataX前置SQL', 'DataX 任务执行前执行的 SQL 语句', 'text', 'dp-DataXTask', false),
  sp('dp-prop-102', 'DataX后置SQL', 'DataX 任务执行完成后执行的 SQL 语句', 'text', 'dp-DataXTask', false),
  sp('dp-prop-103', 'DataX目标表', 'DataX 数据写入的目标表名', 'text', 'dp-DataXTask', true),
  sp('dp-prop-104', 'DataX查询SQL', 'DataX 源端数据提取的查询 SQL', 'text', 'dp-DataXTask', false),

  // ── SeaTunnel 环境配置（ExecutionMode 的 env_template 参数） ──
  sp('dp-prop-49', 'Checkpoint间隔', 'SeaTunnel Checkpoint 间隔时间（毫秒）', 'text', 'dp-ExecutionMode', false),
  sp('dp-prop-50', 'Checkpoint超时', 'SeaTunnel Checkpoint 超时时间（毫秒）', 'text', 'dp-ExecutionMode', false),
  sp('dp-prop-51', '作业名称', 'SeaTunnel 作业名称（job.name）', 'text', 'dp-ExecutionMode', false),
  sp('dp-prop-52', '并行度', 'SeaTunnel 任务并行度（parallelism）', 'integer', 'dp-ExecutionMode', false),
  sp('dp-prop-53', '重试次数', 'SeaTunnel 任务失败重试次数', 'integer', 'dp-ExecutionMode', false),
  sp('dp-prop-105', '环境配置模板', 'ExecutionMode 的环境配置模板，包含 HOCON 格式的 env 配置块', 'text', 'dp-ExecutionMode', false),

  // ── Kafka 源配置 ──
  sp('dp-prop-54', 'Bootstrap地址', 'Kafka Bootstrap Server 地址列表', 'text', 'dp-KafkaSource', false, '${{env.kafka.bootstrap_servers}}'),
  sp('dp-prop-55', 'Topic名称', 'Kafka 消费 Topic 名称', 'text', 'dp-KafkaSource', true),
  sp('dp-prop-56', '起始偏移量', 'Kafka 消费者起始偏移量：earliest/latest', 'text', 'dp-KafkaSource', false, 'earliest'),
  sp('dp-prop-57', '消费者组', 'Kafka 消费者组 ID', 'text', 'dp-KafkaSource', false, 'auto'),
  sp('dp-prop-58', 'Checkpoint提交', 'Kafka 是否在 Checkpoint 时提交偏移量', 'boolean', 'dp-KafkaSource', false, 'true'),
  sp('dp-prop-59', '轮询超时', 'Kafka 消费者轮询超时时间（毫秒）', 'integer', 'dp-KafkaSource', false, '1000'),
  sp('dp-prop-60', '最大拉取记录数', 'Kafka 消费者单次最大拉取记录数', 'integer', 'dp-KafkaSource', false, '500'),
  sp('dp-prop-61', 'Schema字段', 'Kafka 数据的 Schema 字段定义', 'text', 'dp-KafkaSource', true),
  sp('dp-prop-62', 'Debezium包含Schema', 'Debezium 消息是否包含 Schema 信息', 'boolean', 'dp-KafkaSource', false, 'false'),
  sp('dp-prop-63', '数据格式', 'Kafka 数据序列化格式：json/debezium_json/avro', 'text', 'dp-KafkaSource', false, 'debezium_json'),

  // ── MySQL 源配置（MysqlBatchSource 与 MysqlCdcSource 共用） ──
  mp('dp-prop-64', '主机名', 'MySQL 数据库主机地址', 'text', [
    { classId: 'dp-MysqlBatchSource', required: true },
    { classId: 'dp-MysqlCdcSource', required: true },
  ]),
  mp('dp-prop-65', '端口', 'MySQL 数据库端口', 'integer', [
    { classId: 'dp-MysqlBatchSource', required: false, defaultValue: '3306' },
    { classId: 'dp-MysqlCdcSource', required: false, defaultValue: '3306' },
  ]),
  mp('dp-prop-66', '数据库名', 'MySQL 数据库名称', 'text', [
    { classId: 'dp-MysqlBatchSource', required: true },
    { classId: 'dp-MysqlCdcSource', required: true },
  ]),
  mp('dp-prop-67', '表名', 'MySQL 数据表名称', 'text', [
    { classId: 'dp-MysqlBatchSource', required: true },
    { classId: 'dp-MysqlCdcSource', required: true },
  ]),
  mp('dp-prop-68', '用户名', 'MySQL 数据库用户名', 'text', [
    { classId: 'dp-MysqlBatchSource', required: true },
    { classId: 'dp-MysqlCdcSource', required: true },
  ]),
  mp('dp-prop-69', '密码', 'MySQL 数据库密码', 'text', [
    { classId: 'dp-MysqlBatchSource', required: true },
    { classId: 'dp-MysqlCdcSource', required: true },
  ]),
  sp('dp-prop-70', 'ServerID', 'MySQL CDC Server ID', 'text', 'dp-MysqlCdcSource', false, '5400'),

  // ── Oracle 源配置 ──
  sp('dp-prop-71', 'JDBC连接串', 'Oracle JDBC 连接 URL', 'text', 'dp-OracleSource', true),
  sp('dp-prop-72', 'Oracle Schema', 'Oracle 数据库 Schema 名称', 'text', 'dp-OracleSource', true),
  sp('dp-prop-73', 'Oracle驱动类', 'Oracle JDBC 驱动类名', 'text', 'dp-OracleSource', false, 'oracle.jdbc.OracleDriver'),
  sp('dp-prop-74', 'Oracle查询', 'Oracle 自定义查询 SQL', 'text', 'dp-OracleSource', false),
  sp('dp-prop-106', 'Oracle用户名', 'Oracle 数据库用户名（源端）', 'text', 'dp-OracleSource', true),
  sp('dp-prop-107', 'Oracle密码', 'Oracle 数据库密码（源端）', 'text', 'dp-OracleSource', true),
  sp('dp-prop-108', 'Oracle表名', 'Oracle 源数据表名称', 'text', 'dp-OracleSource', true),

  // ── Doris 目标配置 ──
  sp('dp-prop-75', 'FE节点', 'Doris FE 节点地址列表', 'text', 'dp-DorisSink', false, '${{env.doris.fenodes}}'),
  sp('dp-prop-76', 'Doris用户', 'Doris 数据库用户名', 'text', 'dp-DorisSink', false, '${{env.doris.username}}'),
  sp('dp-prop-77', 'Doris密码', 'Doris 数据库密码', 'text', 'dp-DorisSink', false, '${{env.doris.password}}'),
  sp('dp-prop-78', '目标数据库', 'Doris 目标数据库名称', 'text', 'dp-DorisSink', true),
  sp('dp-prop-79', '目标表名', 'Doris 目标表名称', 'text', 'dp-DorisSink', true),
  sp('dp-prop-80', '数据格式', 'Doris 写入数据格式：json/csv', 'text', 'dp-DorisSink', false, 'json'),
  sp('dp-prop-81', '批量大小', 'Doris Stream Load 单批次大小', 'integer', 'dp-DorisSink', false, '10000'),
  sp('dp-prop-82', '缓冲区计数', 'Doris Sink 缓冲区计数', 'integer', 'dp-DorisSink', false, '3'),
  sp('dp-prop-83', 'Buffer大小', 'Doris Sink Buffer 大小（字节）', 'integer', 'dp-DorisSink', false, '1048576'),
  sp('dp-prop-84', '检查间隔', 'Doris Sink 检查间隔（毫秒）', 'integer', 'dp-DorisSink', false, '10000'),
  sp('dp-prop-85', '启用2PC', 'Doris 是否启用两阶段提交', 'text', 'dp-DorisSink', false, 'true'),
  sp('dp-prop-86', '启用删除', 'Doris Sink 是否支持删除操作', 'text', 'dp-DorisSink', false, 'false'),
  sp('dp-prop-87', 'Label前缀', 'Doris Stream Load Label 前缀', 'text', 'dp-DorisSink', false, 'batch'),
  sp('dp-prop-88', '扩展配置', 'Doris 额外配置项', 'text', 'dp-DorisSink', false),
  sp('dp-prop-109', 'Schema保存模式', 'Doris Sink 的 Schema 保存模式：IGNORE/CREATE/ERROR_IF_EXISTS', 'text', 'dp-DorisSink', false, 'IGNORE'),
  sp('dp-prop-110', '按行读取JSON', 'Doris 是否按行读取 JSON 输入', 'text', 'dp-DorisSink', false, 'true'),

  // ── Oracle Sink 配置 ──
  sp('dp-prop-89', 'Oracle目标用户', 'Oracle 目标数据库用户名', 'text', 'dp-OracleSink', true),
  sp('dp-prop-90', 'Oracle目标密码', 'Oracle 目标数据库密码', 'text', 'dp-OracleSink', true),
  sp('dp-prop-91', 'Oracle目标数据库', 'Oracle 目标数据库名称', 'text', 'dp-OracleSink', true),
  sp('dp-prop-92', 'Oracle目标表', 'Oracle 目标表名称', 'text', 'dp-OracleSink', true),
  sp('dp-prop-93', 'Oracle主键', 'Oracle 目标表主键字段名', 'text', 'dp-OracleSink', true, '"id"'),

  // ── Transform 通用属性 ──
  mp('dp-prop-94', '输入名称', '转换器的输入名称，对应上游 Source 的输出名称（plugin_input）', 'text', [
    { classId: 'dp-Transform', required: false },
    { classId: 'dp-CopyTransform', required: false },
    { classId: 'dp-FieldMapperTransform', required: false },
    { classId: 'dp-FilterTransform', required: false },
    { classId: 'dp-ReplaceTransform', required: false },
    { classId: 'dp-SplitTransform', required: false },
    { classId: 'dp-SqlTransform', required: false },
  ]),
  mp('dp-prop-95', '输出名称', '转换器的输出名称，供下游 Sink 引用（plugin_output）', 'text', [
    { classId: 'dp-Transform', required: false },
    { classId: 'dp-CopyTransform', required: false },
    { classId: 'dp-FieldMapperTransform', required: false },
    { classId: 'dp-FilterTransform', required: false },
    { classId: 'dp-ReplaceTransform', required: false },
    { classId: 'dp-SplitTransform', required: false },
    { classId: 'dp-SqlTransform', required: false },
  ]),

  // ── 数据源与组件元信息 ──
  sp('dp-prop-96', '数据源类型', 'Dolphin Scheduler 数据源类型：MYSQL/ORACLE/POSTGRESQL/DORIS', 'text', 'dp-DolphinDataSource', true),
  // 以下两个属性用于每个 SeaTunnel 组件的参数声明，标记哪些参数是可选/必填的
  mp('dp-prop-111', '可选参数列表', '该组件的可选参数名称列表（逗号分隔）', 'text', [
    { classId: 'dp-SourceConnector', required: false },
    { classId: 'dp-SinkConnector', required: false },
    { classId: 'dp-Transform', required: false },
    { classId: 'dp-CopyTransform', required: false },
    { classId: 'dp-FieldMapperTransform', required: false },
    { classId: 'dp-FilterTransform', required: false },
    { classId: 'dp-ReplaceTransform', required: false },
    { classId: 'dp-SplitTransform', required: false },
    { classId: 'dp-SqlTransform', required: false },
    { classId: 'dp-KafkaSource', required: false },
    { classId: 'dp-MysqlBatchSource', required: false },
    { classId: 'dp-MysqlCdcSource', required: false },
    { classId: 'dp-OracleSource', required: false },
    { classId: 'dp-DorisSink', required: false },
    { classId: 'dp-OracleSink', required: false },
  ]),
  mp('dp-prop-112', '必填参数列表', '该组件的必填参数名称列表（逗号分隔）', 'text', [
    { classId: 'dp-SourceConnector', required: false },
    { classId: 'dp-SinkConnector', required: false },
    { classId: 'dp-Transform', required: false },
    { classId: 'dp-CopyTransform', required: false },
    { classId: 'dp-FieldMapperTransform', required: false },
    { classId: 'dp-FilterTransform', required: false },
    { classId: 'dp-ReplaceTransform', required: false },
    { classId: 'dp-SplitTransform', required: false },
    { classId: 'dp-SqlTransform', required: false },
    { classId: 'dp-KafkaSource', required: false },
    { classId: 'dp-MysqlBatchSource', required: false },
    { classId: 'dp-MysqlCdcSource', required: false },
    { classId: 'dp-OracleSource', required: false },
    { classId: 'dp-DorisSink', required: false },
    { classId: 'dp-OracleSink', required: false },
  ]),
  // HOCON 模板存储属性
  mp('dp-prop-113', 'HOCON模板', 'HOCON 格式的配置模板内容', 'text', [
    { classId: 'dp-SourceConnector', required: false },
    { classId: 'dp-SinkConnector', required: false },
    { classId: 'dp-Transform', required: false },
    { classId: 'dp-CopyTransform', required: false },
    { classId: 'dp-FieldMapperTransform', required: false },
    { classId: 'dp-FilterTransform', required: false },
    { classId: 'dp-ReplaceTransform', required: false },
    { classId: 'dp-SplitTransform', required: false },
    { classId: 'dp-SqlTransform', required: false },
    { classId: 'dp-KafkaSource', required: false },
    { classId: 'dp-MysqlBatchSource', required: false },
    { classId: 'dp-MysqlCdcSource', required: false },
    { classId: 'dp-OracleSource', required: false },
    { classId: 'dp-DorisSink', required: false },
    { classId: 'dp-OracleSink', required: false },
  ]),
]

// ============================================================
// Relation 数据 (13 条关系)
// ============================================================

const dolphinRelations: Relation[] = [
  // ── 组件 → 任务类型 ──
  { id: 'dp-rel-1', ontologyId: ONTOLOGY_ID, name: 'belongsToTaskType', description: 'SeaTunnel 组件属于某个任务类型', endpoints: [{ sourceClassId: 'dp-SeaTunnelComponent', targetClassId: 'dp-TaskType' }], properties: ['Functional'] },
  { id: 'dp-rel-2', ontologyId: ONTOLOGY_ID, name: 'correspondsToDataSource', description: 'SeaTunnel 组件关联 Dolphin 数据源定义', endpoints: [{ sourceClassId: 'dp-SeaTunnelComponent', targetClassId: 'dp-DolphinDataSource' }], properties: ['Functional'] },
  { id: 'dp-rel-3', ontologyId: ONTOLOGY_ID, name: 'supportsEngine', description: 'SeaTunnel 组件支持执行的引擎', endpoints: [{ sourceClassId: 'dp-SeaTunnelComponent', targetClassId: 'dp-ExecutionEngine' }], properties: [] },
  { id: 'dp-rel-4', ontologyId: ONTOLOGY_ID, name: 'supportsMode', description: 'SeaTunnel 组件支持的执行模式', endpoints: [{ sourceClassId: 'dp-SeaTunnelComponent', targetClassId: 'dp-ExecutionMode' }], properties: [] },

  // ── 任务类型 → 引擎 ──
  { id: 'dp-rel-5', ontologyId: ONTOLOGY_ID, name: 'hasDefaultEngine', description: '任务类型有默认执行引擎', endpoints: [{ sourceClassId: 'dp-TaskType', targetClassId: 'dp-ExecutionEngine' }], properties: ['Functional'] },

  // ── Spark 任务 → 部署模式 ──
  { id: 'dp-rel-6', ontologyId: ONTOLOGY_ID, name: 'hasDeployMode', description: 'Spark 任务指定部署模式', endpoints: [{ sourceClassId: 'dp-SparkTask', targetClassId: 'dp-DeployMode' }], properties: ['Functional'] },

  // ── 有效组合 ──
  { id: 'dp-rel-7', ontologyId: ONTOLOGY_ID, name: 'hasSource', description: '有效组合包含源连接器', endpoints: [{ sourceClassId: 'dp-ValidCombination', targetClassId: 'dp-SourceConnector' }], properties: ['Functional'] },
  { id: 'dp-rel-8', ontologyId: ONTOLOGY_ID, name: 'hasSink', description: '有效组合包含目标连接器', endpoints: [{ sourceClassId: 'dp-ValidCombination', targetClassId: 'dp-SinkConnector' }], properties: ['Functional'] },
  { id: 'dp-rel-9', ontologyId: ONTOLOGY_ID, name: 'hasTransform', description: '有效组合包含转换器', endpoints: [{ sourceClassId: 'dp-ValidCombination', targetClassId: 'dp-Transform' }], properties: [] },
  { id: 'dp-rel-10', ontologyId: ONTOLOGY_ID, name: 'hasEngine', description: '有效组合指定执行引擎', endpoints: [{ sourceClassId: 'dp-ValidCombination', targetClassId: 'dp-ExecutionEngine' }], properties: [] },
  { id: 'dp-rel-11', ontologyId: ONTOLOGY_ID, name: 'hasMode', description: '有效组合指定执行模式', endpoints: [{ sourceClassId: 'dp-ValidCombination', targetClassId: 'dp-ExecutionMode' }], properties: ['Functional'] },
  { id: 'dp-rel-12', ontologyId: ONTOLOGY_ID, name: 'hasSourceDatasource', description: '有效组合指定源数据源', endpoints: [{ sourceClassId: 'dp-ValidCombination', targetClassId: 'dp-DolphinDataSource' }], properties: ['Functional'] },
  { id: 'dp-rel-13', ontologyId: ONTOLOGY_ID, name: 'hasSinkDatasource', description: '有效组合指定目标数据源', endpoints: [{ sourceClassId: 'dp-ValidCombination', targetClassId: 'dp-DolphinDataSource' }], properties: ['Functional'] },
]

// ============================================================
// Instance 数据 (约 86 个实例)
// ============================================================

const dolphinInstances: Instance[] = [
  // ═══ 执行模式 (2) ═══
  { id: 'dp-inst-batch-mode', ontologyId: ONTOLOGY_ID, classId: 'dp-ExecutionMode', name: 'batch_mode', description: '批处理模式（BATCH），一次性读取数据后处理写入，适用于离线定时同步', properties: { '作业名称': 'BATCH', '并行度': 1, '重试次数': 3, 'Checkpoint间隔': '60000' }, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-streaming-mode', ontologyId: ONTOLOGY_ID, classId: 'dp-ExecutionMode', name: 'streaming_mode', description: '流处理模式（STREAMING），持续消费数据源并实时写入目标，适用于实时数据同步', properties: { '作业名称': 'STREAMING', '并行度': 1, '重试次数': 3, 'Checkpoint间隔': '60000', 'Checkpoint超时': '300000' }, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 部署模式 (3) ═══
  { id: 'dp-inst-client-deploy', ontologyId: ONTOLOGY_ID, classId: 'dp-DeployMode', name: 'client_deploy', description: '客户端模式（client），Driver 运行在提交客户端节点', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-cluster-deploy', ontologyId: ONTOLOGY_ID, classId: 'dp-DeployMode', name: 'cluster_deploy', description: '集群模式（cluster），Driver 运行在集群 Worker 节点', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-local-deploy', ontologyId: ONTOLOGY_ID, classId: 'dp-DeployMode', name: 'local_deploy', description: '本地模式（local），直接在本地运行', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 执行引擎 (3) ═══
  { id: 'dp-inst-flink-engine', ontologyId: ONTOLOGY_ID, classId: 'dp-FlinkEngine', name: 'flink_engine', description: 'Apache Flink 引擎，支持流批一体，适合实时和准实时数据同步场景', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-spark-engine', ontologyId: ONTOLOGY_ID, classId: 'dp-SparkEngine', name: 'spark_engine', description: 'Apache Spark 引擎，适合大规模离线批量数据同步', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-zeta-engine', ontologyId: ONTOLOGY_ID, classId: 'dp-ZetaEngine', name: 'zeta_engine', description: 'SeaTunnel Zeta 原生引擎，轻量无外部依赖，适合独立部署场景', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 数据源 (4) ═══
  { id: 'dp-inst-ds-doris', ontologyId: ONTOLOGY_ID, classId: 'dp-DolphinDataSource', name: 'ds_doris', description: 'Apache Doris 数据源，用于 Dolphin Scheduler 中注册的 Doris 数据源定义', properties: { '数据源类型': 'DORIS' }, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-ds-mysql', ontologyId: ONTOLOGY_ID, classId: 'dp-DolphinDataSource', name: 'ds_mysql', description: 'MySQL 数据源，用于 Dolphin Scheduler 中注册的 MySQL 数据源定义', properties: { '数据源类型': 'MYSQL' }, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-ds-oracle', ontologyId: ONTOLOGY_ID, classId: 'dp-DolphinDataSource', name: 'ds_oracle', description: 'Oracle 数据源，用于 Dolphin Scheduler 中注册的 Oracle 数据源定义', properties: { '数据源类型': 'ORACLE' }, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-ds-postgresql', ontologyId: ONTOLOGY_ID, classId: 'dp-DolphinDataSource', name: 'ds_postgresql', description: 'PostgreSQL 数据源，用于 Dolphin Scheduler 中注册的 PostgreSQL 数据源定义', properties: { '数据源类型': 'POSTGRESQL' }, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 任务类型 (6) ═══
  { id: 'dp-inst-seatunnel-task', ontologyId: ONTOLOGY_ID, classId: 'dp-SeaTunnelTask', name: 'seatunnel_task', description: 'SeaTunnel 同步任务，支持复杂的 Source-Transform-Sink 管道配置', properties: { 'SeaTunnel版本': '2.3.9', '程序类型': 'SEATUNNEL' }, relations: [{ relationId: 'dp-rel-5', targetInstanceId: 'dp-inst-flink-engine' }], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-spark-task', ontologyId: ONTOLOGY_ID, classId: 'dp-SparkTask', name: 'spark_task', description: 'Spark 计算任务，提交自定义 Spark 应用程序到集群运行', properties: { 'Spark主类': '', 'Spark主JAR': '', 'Spark部署模式': '', 'Spark Master': '' }, relations: [{ relationId: 'dp-rel-5', targetInstanceId: 'dp-inst-spark-engine' }], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-shell-task', ontologyId: ONTOLOGY_ID, classId: 'dp-ShellTask', name: 'shell_task', description: 'Shell 脚本任务，执行自定义 Shell 命令或脚本', properties: { 'Shell类型': 'sh' }, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-python-task', ontologyId: ONTOLOGY_ID, classId: 'dp-PythonTask', name: 'python_task', description: 'Python 脚本任务，执行自定义 Python 程序', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-sql-task', ontologyId: ONTOLOGY_ID, classId: 'dp-SqlTask', name: 'sql_task', description: 'SQL 查询任务，对指定数据源执行 SQL 语句', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-datax-task', ontologyId: ONTOLOGY_ID, classId: 'dp-DataXTask', name: 'datax_task', description: 'DataX 数据同步任务，使用阿里 DataX 引擎执行异构数据源同步', properties: {}, relations: [], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 源连接器 (4) ═══
  { id: 'dp-inst-kafka-source', ontologyId: ONTOLOGY_ID, classId: 'dp-KafkaSource', name: 'kafka_source', description: 'Kafka 源连接器，消费 Kafka 主题数据', properties: { 'Bootstrap地址': '${{env.kafka.bootstrap_servers}}', '起始偏移量': 'earliest', '消费者组': 'auto', '数据格式': 'debezium_json', 'Schema字段': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-4', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-mysql-batch-source', ontologyId: ONTOLOGY_ID, classId: 'dp-MysqlBatchSource', name: 'mysql_batch_source', description: 'MySQL 批量源连接器，通过 JDBC 查询 MySQL 表数据', properties: { '端口': 3306, '主机名': '', '数据库名': '', '表名': '', '用户名': '', '密码': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
    { relationId: 'dp-rel-2', targetInstanceId: 'dp-inst-ds-mysql' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-4', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-mysql-cdc-source', ontologyId: ONTOLOGY_ID, classId: 'dp-MysqlCdcSource', name: 'mysql_cdc_source', description: 'MySQL CDC 源连接器，实时捕获 MySQL binlog 变更', properties: { '端口': 3306, 'ServerID': '5400', '主机名': '', '数据库名': '', '表名': '', '用户名': '', '密码': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
    { relationId: 'dp-rel-2', targetInstanceId: 'dp-inst-ds-mysql' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-4', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-oracle-source', ontologyId: ONTOLOGY_ID, classId: 'dp-OracleSource', name: 'oracle_source', description: 'Oracle 源连接器，通过 JDBC 查询 Oracle 表', properties: { 'Oracle驱动类': 'oracle.jdbc.OracleDriver', 'JDBC连接串': '', 'Oracle Schema': '', 'Oracle用户名': '', 'Oracle密码': '', 'Oracle表名': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
    { relationId: 'dp-rel-2', targetInstanceId: 'dp-inst-ds-oracle' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-4', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 目标连接器 (3) ═══
  { id: 'dp-inst-doris-batch-sink', ontologyId: ONTOLOGY_ID, classId: 'dp-DorisSink', name: 'doris_batch_sink', description: 'Doris 批量目标连接器，批量写入 Doris 表，适用于离线数据同步', properties: { 'FE节点': '${{env.doris.fenodes}}', 'Doris用户': '${{env.doris.username}}', 'Doris密码': '${{env.doris.password}}', '数据格式': 'json', '批量大小': 10000, 'Label前缀': 'batch', '启用2PC': 'true', '启用删除': 'false' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
    { relationId: 'dp-rel-2', targetInstanceId: 'dp-inst-ds-doris' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-4', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-doris-streaming-sink', ontologyId: ONTOLOGY_ID, classId: 'dp-DorisSink', name: 'doris_streaming_sink', description: 'Doris 流式目标连接器，实时写入 Doris 表，适用于 CDC 数据同步', properties: { 'FE节点': '${{env.doris.fenodes}}', 'Doris用户': '${{env.doris.username}}', 'Doris密码': '${{env.doris.password}}', '数据格式': 'json', '批量大小': 500, 'Label前缀': 'streaming', '启用2PC': 'true', '启用删除': 'true' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
    { relationId: 'dp-rel-2', targetInstanceId: 'dp-inst-ds-doris' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-4', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-oracle-sink', ontologyId: ONTOLOGY_ID, classId: 'dp-OracleSink', name: 'oracle_sink', description: 'Oracle 目标连接器，通过 JDBC 写入 Oracle 数据库', properties: { 'Oracle驱动类': 'oracle.jdbc.OracleDriver', 'Oracle主键': '"id"', 'Oracle目标用户': '', 'Oracle目标密码': '', 'Oracle目标数据库': '', 'Oracle目标表': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
    { relationId: 'dp-rel-2', targetInstanceId: 'dp-inst-ds-oracle' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-3', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-4', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-4', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 转换器 (6) ═══
  { id: 'dp-inst-copy-transform', ontologyId: ONTOLOGY_ID, classId: 'dp-CopyTransform', name: 'copy_transform', description: '字段复制转换器，选择指定字段复制到输出管道', properties: { '输入名称': '', '输出名称': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-fieldmapper-transform', ontologyId: ONTOLOGY_ID, classId: 'dp-FieldMapperTransform', name: 'fieldmapper_transform', description: '字段映射转换器，将输入字段名映射为新字段名', properties: { '输入名称': '', '输出名称': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-filter-transform', ontologyId: ONTOLOGY_ID, classId: 'dp-FilterTransform', name: 'filter_transform', description: '字段过滤转换器，保留指定字段移除其余字段', properties: { '输入名称': '', '输出名称': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-replace-transform', ontologyId: ONTOLOGY_ID, classId: 'dp-ReplaceTransform', name: 'replace_transform', description: '字符串替换转换器，对字段值执行正则/普通替换', properties: { '输入名称': '', '输出名称': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-split-transform', ontologyId: ONTOLOGY_ID, classId: 'dp-SplitTransform', name: 'split_transform', description: '字段拆分转换器，按分隔符拆分字段为多个输出字段', properties: { '输入名称': '', '输出名称': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-sql-transform', ontologyId: ONTOLOGY_ID, classId: 'dp-SqlTransform', name: 'sql_transform', description: 'SQL转换器，使用标准 SQL 处理数据', properties: { '输入名称': '', '输出名称': '' }, relations: [
    { relationId: 'dp-rel-1', targetInstanceId: 'dp-inst-seatunnel-task' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 有效组合 — 批量模式 (5 基础 + 6 含转换器变体 = 11) ═══
  { id: 'dp-inst-vc-mysql-batch-doris-batch', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_batch_doris_batch', description: 'MySQL批量→Doris批量：最常用的离线数据同步场景（MySQL→Doris）', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-batch-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-batch-sink' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-mysql' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-doris' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-mysql-batch-oracle-batch', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_batch_oracle_batch', description: 'MySQL批量→Oracle批量：MySQL到Oracle的离线数据迁移', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-batch-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-oracle-sink' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-mysql' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-oracle' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-oracle-doris-batch', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_oracle_doris_batch', description: 'Oracle批量→Doris批量：Oracle到Doris的离线数据同步', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-oracle-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-batch-sink' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-oracle' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-doris' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-oracle-oracle-batch', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_oracle_oracle_batch', description: 'Oracle→Oracle批量：Oracle 到 Oracle 的同构数据同步', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-oracle-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-oracle-sink' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-oracle' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-oracle' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  // Oracle→Doris 批量 + 各 Transform 变体
  { id: 'dp-inst-vc-oracle-doris-batch-copy', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_oracle_doris_batch_copy', description: 'Oracle→Doris批量（含Copy转换）：同步时保留指定字段子集', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-oracle-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-batch-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-copy-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-oracle-doris-batch-fieldmapper', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_oracle_doris_batch_fieldmapper', description: 'Oracle→Doris批量（含FieldMapper转换）：字段映射对齐', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-oracle-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-batch-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-fieldmapper-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-oracle-doris-batch-filter', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_oracle_doris_batch_filter', description: 'Oracle→Doris批量（含Filter转换）：数据列裁剪', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-oracle-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-batch-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-filter-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-oracle-doris-batch-replace', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_oracle_doris_batch_replace', description: 'Oracle→Doris批量（含Replace转换）：数据清洗替换', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-oracle-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-batch-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-replace-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-oracle-doris-batch-split', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_oracle_doris_batch_split', description: 'Oracle→Doris批量（含Split转换）：字段拆分', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-oracle-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-batch-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-split-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-oracle-doris-batch-sql', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_oracle_doris_batch_sql', description: 'Oracle→Doris批量（含SQL转换）：SQL 聚合运算', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-oracle-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-batch-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-sql-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-spark-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 有效组合 — 流式模式 (16) ═══
  // Kafka→Doris 流式 (7: 基础 + 6 种 Transform)
  { id: 'dp-inst-vc-kafka-doris-streaming', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_kafka_doris_streaming', description: 'Kafka→Doris流式：最常用的实时数据同步场景（Kafka→Doris）', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-kafka-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-kafka-doris-streaming-copy', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_kafka_doris_streaming_copy', description: 'Kafka→Doris流式（含Copy转换）：字段复制', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-kafka-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-copy-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-kafka-doris-streaming-fieldmapper', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_kafka_doris_streaming_fieldmapper', description: 'Kafka→Doris流式（含FieldMapper转换）：字段映射', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-kafka-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-fieldmapper-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-kafka-doris-streaming-filter', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_kafka_doris_streaming_filter', description: 'Kafka→Doris流式（含Filter转换）：实时同步时裁剪不需要的字段', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-kafka-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-filter-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-kafka-doris-streaming-replace', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_kafka_doris_streaming_replace', description: 'Kafka→Doris流式（含Replace转换）：实时数据清洗', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-kafka-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-replace-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-kafka-doris-streaming-split', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_kafka_doris_streaming_split', description: 'Kafka→Doris流式（含Split转换）：字段拆分', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-kafka-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-split-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-kafka-doris-streaming-sql', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_kafka_doris_streaming_sql', description: 'Kafka→Doris流式（含SQL转换）：使用SQL对实时数据进行聚合转换', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-kafka-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-sql-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  // MySQL CDC→Doris 流式 (7: 基础 + 6 种 Transform)
  { id: 'dp-inst-vc-mysql-cdc-doris-streaming', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_cdc_doris_streaming', description: 'MySQL CDC→Doris流式：MySQL binlog实时同步到Doris', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-cdc-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-mysql' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-doris' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-mysql-cdc-doris-streaming-copy', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_cdc_doris_streaming_copy', description: 'MySQL CDC→Doris流式（含Copy转换）：字段复制', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-cdc-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-copy-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-mysql-cdc-doris-streaming-fieldmapper', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_cdc_doris_streaming_fieldmapper', description: 'MySQL CDC→Doris流式（含字段映射）：实时同步时映射字段名', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-cdc-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-fieldmapper-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-mysql-cdc-doris-streaming-filter', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_cdc_doris_streaming_filter', description: 'MySQL CDC→Doris流式（含Filter转换）：字段过滤', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-cdc-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-filter-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-mysql-cdc-doris-streaming-replace', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_cdc_doris_streaming_replace', description: 'MySQL CDC→Doris流式（含Replace转换）：数据替换清洗', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-cdc-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-replace-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-mysql-cdc-doris-streaming-split', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_cdc_doris_streaming_split', description: 'MySQL CDC→Doris流式（含Split转换）：字段拆分', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-cdc-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-split-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-mysql-cdc-doris-streaming-sql', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_cdc_doris_streaming_sql', description: 'MySQL CDC→Doris流式（含SQL转换）：SQL 聚合运算', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-cdc-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-doris-streaming-sink' },
    { relationId: 'dp-rel-9', targetInstanceId: 'dp-inst-sql-transform' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  // Kafka→Oracle 流式、MySQL CDC→Oracle 流式
  { id: 'dp-inst-vc-kafka-oracle-streaming', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_kafka_oracle_streaming', description: 'Kafka→Oracle流式：Kafka实时数据同步到Oracle', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-kafka-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-oracle-sink' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-mysql-cdc-oracle-streaming', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_mysql_cdc_oracle_streaming', description: 'MySQL CDC→Oracle流式：MySQL binlog实时同步到Oracle', properties: {}, relations: [
    { relationId: 'dp-rel-7', targetInstanceId: 'dp-inst-mysql-cdc-source' },
    { relationId: 'dp-rel-8', targetInstanceId: 'dp-inst-oracle-sink' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-flink-engine' },
    { relationId: 'dp-rel-10', targetInstanceId: 'dp-inst-zeta-engine' },
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-streaming-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-mysql' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-oracle' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 有效组合 — DataX (5) ═══
  { id: 'dp-inst-vc-datax-mysql-doris', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_datax_mysql_doris', description: 'DataX MySQL→Doris：通过 DataX 引擎将 MySQL 数据批量导入 Doris', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-mysql' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-doris' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-datax-mysql-oracle', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_datax_mysql_oracle', description: 'DataX MySQL→Oracle：通过 DataX 引擎将 MySQL 数据导入 Oracle', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-mysql' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-oracle' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-datax-oracle-doris', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_datax_oracle_doris', description: 'DataX Oracle→Doris：通过 DataX 引擎将 Oracle 数据导入 Doris', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-oracle' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-doris' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-datax-oracle-oracle', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_datax_oracle_oracle', description: 'DataX Oracle→Oracle：通过 DataX 引擎进行 Oracle 到 Oracle 数据迁移', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-oracle' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-oracle' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-datax-oracle-postgresql', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_datax_oracle_postgresql', description: 'DataX Oracle→PostgreSQL：通过 DataX 引擎将 Oracle 数据导入 PostgreSQL', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-oracle' },
    { relationId: 'dp-rel-13', targetInstanceId: 'dp-inst-ds-postgresql' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },

  // ═══ 有效组合 — SQL任务 (4) ═══
  { id: 'dp-inst-vc-sql-mysql', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_sql_mysql', description: 'SQL任务连接MySQL数据源', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-mysql' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-sql-oracle', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_sql_oracle', description: 'SQL任务连接Oracle数据源', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-oracle' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-sql-doris', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_sql_doris', description: 'SQL任务连接Doris数据源', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-doris' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'dp-inst-vc-sql-postgresql', ontologyId: ONTOLOGY_ID, classId: 'dp-ValidCombination', name: 'vc_sql_postgresql', description: 'SQL任务连接PostgreSQL数据源', properties: {}, relations: [
    { relationId: 'dp-rel-11', targetInstanceId: 'dp-inst-batch-mode' },
    { relationId: 'dp-rel-12', targetInstanceId: 'dp-inst-ds-postgresql' },
  ], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
]

// ============================================================
// ActionType 数据 (10 个)
// ============================================================

const dolphinActionTypes: ActionType[] = [
  {
    id: 'dp-at-1', ontologyId: ONTOLOGY_ID, classId: 'dp-SeaTunnelTask',
    name: '创建SeaTunnel同步任务', description: '在 Dolphin Scheduler 中创建 SeaTunnel 数据同步任务，配置 Source/Sink 连接器和 HOCON 配置',
    status: 'active',
    params: [
      { name: 'taskName', type: 'text', required: true, description: '任务节点名称' },
      { name: 'sourceType', type: 'text', required: true, description: '源连接器类型：KafkaSource/MysqlBatchSource/MysqlCdcSource/OracleSource' },
      { name: 'sinkType', type: 'text', required: true, description: '目标连接器类型：DorisSink/OracleSink' },
      { name: 'engineName', type: 'text', required: false, description: '执行引擎：Flink/Spark/Zeta', defaultValue: 'Flink' },
    ],
    scriptBody: 'execute createSeatunnelTask --name=${taskName} --source=${sourceType} --sink=${sinkType} --engine=${engineName}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-2', ontologyId: ONTOLOGY_ID, classId: 'dp-SparkTask',
    name: '提交Spark任务', description: '在 Dolphin Scheduler 中配置并提交 Spark 应用程序',
    status: 'active',
    params: [
      { name: 'mainClass', type: 'text', required: true, description: 'Spark 应用程序主类' },
      { name: 'mainJar', type: 'text', required: true, description: 'Spark 主 JAR 路径' },
      { name: 'deployMode', type: 'text', required: true, description: '部署模式：client/cluster' },
      { name: 'master', type: 'text', required: true, description: 'Spark Master URL' },
      { name: 'executorCount', type: 'integer', required: false, description: 'Executor 数量', defaultValue: 2 },
    ],
    scriptBody: 'execute submitSparkTask --class=${mainClass} --jar=${mainJar} --mode=${deployMode} --master=${master} --executors=${executorCount}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-3', ontologyId: ONTOLOGY_ID, classId: 'dp-SqlTask',
    name: '创建SQL查询任务', description: '在 Dolphin Scheduler 中创建 SQL 查询任务，指定数据源和执行语句',
    status: 'active',
    params: [
      { name: 'datasourceName', type: 'text', required: true, description: 'Dolphin 数据源名称' },
      { name: 'sqlContent', type: 'text', required: true, description: 'SQL 语句内容' },
      { name: 'sqlType', type: 'text', required: false, description: 'SQL 类型：QUERY/DML', defaultValue: 'QUERY' },
    ],
    scriptBody: 'execute createSqlTask --datasource=${datasourceName} --sql=${sqlContent} --type=${sqlType}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-4', ontologyId: ONTOLOGY_ID, classId: 'dp-DataXTask',
    name: '创建DataX同步任务', description: '在 Dolphin Scheduler 中创建 DataX 数据同步任务',
    status: 'active',
    params: [
      { name: 'sourceDsType', type: 'text', required: true, description: '源数据源类型' },
      { name: 'sourceDs', type: 'text', required: true, description: '源数据源名称' },
      { name: 'targetDsType', type: 'text', required: true, description: '目标数据源类型' },
      { name: 'targetDs', type: 'text', required: true, description: '目标数据源名称' },
      { name: 'targetTable', type: 'text', required: true, description: '目标表名' },
    ],
    scriptBody: 'execute createDataxTask --source-ds-type=${sourceDsType} --source-ds=${sourceDs} --target-ds-type=${targetDsType} --target-ds=${targetDs} --table=${targetTable}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-5', ontologyId: ONTOLOGY_ID, classId: 'dp-SeaTunnelComponent',
    name: '验证连接器兼容性', description: '验证 SeaTunnel Source/Sink/Transform 的组合是否有效，检查引擎和模式兼容性',
    status: 'active',
    params: [
      { name: 'sourceId', type: 'text', required: true, description: '源连接器实例ID' },
      { name: 'sinkId', type: 'text', required: true, description: '目标连接器实例ID' },
      { name: 'engineId', type: 'text', required: true, description: '执行引擎实例ID' },
    ],
    scriptBody: 'execute validateCompatibility --source=${sourceId} --sink=${sinkId} --engine=${engineId}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-6', ontologyId: ONTOLOGY_ID, classId: 'dp-Transform',
    name: '配置数据转换流程', description: '在 SeaTunnel 管道中添加和配置 Transform 转换器',
    status: 'active',
    params: [
      { name: 'transformType', type: 'text', required: true, description: '转换器类型：Copy/FieldMapper/Filter/Replace/Split/Sql' },
      { name: 'inputName', type: 'text', required: true, description: '输入管道名称' },
      { name: 'outputName', type: 'text', required: true, description: '输出管道名称' },
    ],
    scriptBody: 'execute addTransform --type=${transformType} --input=${inputName} --output=${outputName}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-7', ontologyId: ONTOLOGY_ID, classId: 'dp-ExecutionEngine',
    name: '切换执行引擎', description: '切换 SeaTunnel 任务的执行引擎（Flink/Spark/Zeta）',
    status: 'active',
    params: [
      { name: 'engineName', type: 'text', required: true, description: '目标引擎名称：Flink/Spark/Zeta' },
      { name: 'taskId', type: 'text', required: true, description: '任务实例ID' },
    ],
    scriptBody: 'execute switchEngine --engine=${engineName} --task=${taskId}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-8', ontologyId: ONTOLOGY_ID, classId: 'dp-SeaTunnelTask',
    name: '生成HOCON配置文件', description: '根据 Source/Sink/Transform 配置自动生成 SeaTunnel HOCON 配置文件',
    status: 'active',
    params: [
      { name: 'sourceInstanceId', type: 'text', required: true, description: '源连接器实例ID' },
      { name: 'sinkInstanceId', type: 'text', required: true, description: '目标连接器实例ID' },
      { name: 'transformIds', type: 'text', required: false, description: '转换器实例ID列表（逗号分隔）' },
    ],
    scriptBody: 'execute generateHoconConfig --source=${sourceInstanceId} --sink=${sinkInstanceId} --transforms=${transformIds}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-9', ontologyId: ONTOLOGY_ID, classId: 'dp-ShellTask',
    name: '创建Shell脚本任务', description: '在 Dolphin Scheduler 中创建 Shell 脚本执行任务',
    status: 'active',
    params: [
      { name: 'scriptContent', type: 'text', required: true, description: 'Shell 脚本内容' },
      { name: 'shellType', type: 'text', required: false, description: 'Shell 环境：sh/bash', defaultValue: 'sh' },
    ],
    scriptBody: 'execute createShellTask --script=${scriptContent} --shell=${shellType}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'dp-at-10', ontologyId: ONTOLOGY_ID, classId: 'dp-PythonTask',
    name: '创建Python脚本任务', description: '在 Dolphin Scheduler 中创建 Python 脚本执行任务',
    status: 'active',
    params: [
      { name: 'scriptContent', type: 'text', required: true, description: 'Python 脚本内容' },
    ],
    scriptBody: 'execute createPythonTask --script=${scriptContent}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
]

// ============================================================
// InferenceRule 数据 (8 条)
// ============================================================

const dolphinInferenceRules: InferenceRule[] = [
  {
    id: 'dp-ir-1', ontologyId: ONTOLOGY_ID, name: '组合引擎兼容性校验', description: '验证 Source 和 Sink 是否共享至少一个共同支持的引擎',
    classId: 'dp-ValidCombination',
    variables: [
      { id: 'v-dp-vc', name: 'combination', classId: 'dp-ValidCombination' },
    ],
    conditions: [
      { id: 'dp-irc-1', variableId: 'v-dp-vc', propertyId: 'dp-prop-1', operator: 'contains', value: 'vc_' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'dp-ire-1', variableId: 'v-dp-vc', type: 'setProperty', propertyId: 'dp-prop-2', value: '需校验引擎兼容性' },
    ],
  },
  {
    id: 'dp-ir-2', ontologyId: ONTOLOGY_ID, name: 'Kafka源必须流式模式', description: 'Kafka Source 连接器只能配置为流式执行模式（STREAMING）',
    classId: 'dp-KafkaSource',
    variables: [
      { id: 'v-dp-kafka', name: 'kafkaSource', classId: 'dp-KafkaSource' },
    ],
    conditions: [
      { id: 'dp-irc-2', variableId: 'v-dp-kafka', propertyId: 'dp-prop-54', operator: 'contains', value: '$' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'dp-ire-2', variableId: 'v-dp-kafka', type: 'classify', targetClassId: 'dp-ExecutionMode', value: '仅支持流式模式' },
    ],
  },
  {
    id: 'dp-ir-3', ontologyId: ONTOLOGY_ID, name: 'MySQL批量源仅批量模式', description: 'MySQL Batch Source 连接器仅支持批处理模式（BATCH）',
    classId: 'dp-MysqlBatchSource',
    variables: [
      { id: 'v-dp-mysql', name: 'mysqlBatch', classId: 'dp-MysqlBatchSource' },
    ],
    conditions: [
      { id: 'dp-irc-3', variableId: 'v-dp-mysql', propertyId: 'dp-prop-64', operator: 'contains', value: '' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'dp-ire-3', variableId: 'v-dp-mysql', type: 'setProperty', propertyId: 'dp-prop-1', value: '仅支持批量模式' },
    ],
  },
  {
    id: 'dp-ir-4', ontologyId: ONTOLOGY_ID, name: 'Doris批量Sink不支持Spark CDC', description: 'Doris Batch Sink 在 Spark 引擎上不支持 MySQL CDC Source',
    classId: 'dp-ValidCombination',
    variables: [
      { id: 'v-dp-vc', name: 'combination', classId: 'dp-ValidCombination' },
      { id: 'v-dp-source', name: 'source', classId: 'dp-SourceConnector' },
    ],
    conditions: [
      { id: 'dp-irc-4', variableId: 'v-dp-vc', propertyId: 'dp-prop-1', operator: 'contains', value: 'doris' },
    ],
    relationConditions: [
      { id: 'dp-rrc-1', sourceVariableId: 'v-dp-vc', targetVariableId: 'v-dp-source', relationId: 'dp-rel-7' },
    ],
    conclusions: [
      { id: 'dp-ire-4', variableId: 'v-dp-vc', type: 'classify', targetClassId: 'dp-ValidCombination', value: 'Spark不支持CDC组合' },
    ],
  },
  {
    id: 'dp-ir-5', ontologyId: ONTOLOGY_ID, name: 'Spark任务部署模式校验', description: 'Spark 任务部署模式为 client 时，Driver 内存建议不低于 2GB',
    classId: 'dp-SparkTask',
    variables: [
      { id: 'v-dp-spark', name: 'sparkTask', classId: 'dp-SparkTask' },
    ],
    conditions: [
      { id: 'dp-irc-5', variableId: 'v-dp-spark', propertyId: 'dp-prop-18', operator: 'eq', value: 'client' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'dp-ire-5', variableId: 'v-dp-spark', type: 'setProperty', propertyId: 'dp-prop-23', value: '建议≥2GB' },
    ],
  },
  {
    id: 'dp-ir-6', ontologyId: ONTOLOGY_ID, name: 'CDC任务必须启用2PC', description: '流式写入 Doris 时建议启用两阶段提交保证数据一致性',
    classId: 'dp-DorisSink',
    variables: [
      { id: 'v-dp-doris', name: 'dorisSink', classId: 'dp-DorisSink' },
    ],
    conditions: [
      { id: 'dp-irc-6', variableId: 'v-dp-doris', propertyId: 'dp-prop-87', operator: 'contains', value: 'streaming' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'dp-ire-6', variableId: 'v-dp-doris', type: 'setProperty', propertyId: 'dp-prop-85', value: '必须启用2PC' },
    ],
  },
  {
    id: 'dp-ir-7', ontologyId: ONTOLOGY_ID, name: 'DataX仅支持批量模式', description: 'DataX 任务仅支持批处理模式，不支持流式执行',
    classId: 'dp-DataXTask',
    variables: [
      { id: 'v-dp-datax', name: 'dataxTask', classId: 'dp-DataXTask' },
    ],
    conditions: [
      { id: 'dp-irc-7', variableId: 'v-dp-datax', propertyId: 'dp-prop-1', operator: 'contains', value: 'datax' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'dp-ire-7', variableId: 'v-dp-datax', type: 'classify', targetClassId: 'dp-ExecutionMode', value: '仅批量模式' },
    ],
  },
  {
    id: 'dp-ir-8', ontologyId: ONTOLOGY_ID, name: 'Oracle Sink主键必填', description: '使用 Oracle Sink 时必须配置主键字段用于去重',
    classId: 'dp-OracleSink',
    variables: [
      { id: 'v-dp-oracle', name: 'oracleSink', classId: 'dp-OracleSink' },
    ],
    conditions: [
      { id: 'dp-irc-8', variableId: 'v-dp-oracle', propertyId: 'dp-prop-93', operator: 'eq', value: '' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'dp-ire-8', variableId: 'v-dp-oracle', type: 'setProperty', propertyId: 'dp-prop-93', value: '主键不能为空' },
    ],
  },
]

// ============================================================
// 数据封装与导出
// ============================================================

function enrichClass(c: Omit<OntologyClass, 'isDeprecated' | 'disjointClassIds' | 'equivalentClassIds' | 'disjointUnionOf' | 'hasKey' | 'createdAt' | 'updatedAt'> & Partial<OntologyClass>): OntologyClass {
  return {
    isDeprecated: false,
    disjointClassIds: [],
    equivalentClassIds: [],
    disjointUnionOf: [],
    hasKey: [],
    createdAt: '2026-06-01',
    updatedAt: '2026-07-03',
    ...c,
  } as OntologyClass
}

const enrichedClasses = dolphinClassesRaw.map(enrichClass)

export function getDolphinOntology(): Ontology {
  return dolphinOntology
}

export function getDolphinClasses(): OntologyClass[] {
  return enrichedClasses
}

export function getDolphinRelations(): Relation[] {
  return dolphinRelations.map((r) => ({
    inverseRelationId: undefined,
    domainClassIds: [],
    rangeClassIds: [],
    ...r,
  }))
}

export function getDolphinProperties(): Property[] {
  return dolphinProperties
}

export function getDolphinInstances(): Instance[] {
  return dolphinInstances
}

export function getDolphinActionTypes(): ActionType[] {
  return dolphinActionTypes
}

export function getDolphinInferenceRules(): InferenceRule[] {
  return dolphinInferenceRules
}

// ============================================================
// 图状态预计算
// ============================================================

const NODE_WIDTH = 160
const NODE_HEIGHT = 44

function computeDolphinGraphState(): GraphState {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', ranksep: 80, nodesep: 60 })
  g.setDefaultEdgeLabel(() => ({}))

  enrichedClasses.forEach((c) => g.setNode(c.id, { width: NODE_WIDTH, height: NODE_HEIGHT }))
  dolphinRelations.forEach((r) => g.setEdge(r.endpoints[0].sourceClassId, r.endpoints[0].targetClassId))

  dagre.layout(g)

  const layered: Record<string, { x: number; y: number }> = {}
  enrichedClasses.forEach((c) => {
    const node = g.node(c.id)
    if (node) {
      layered[c.id] = { x: node.x - NODE_WIDTH / 2, y: node.y - NODE_HEIGHT / 2 }
    }
  })

  const simNodes = enrichedClasses.map((c) => ({
    id: c.id,
    x: 600 + (Math.random() - 0.5) * 200,
    y: 400 + (Math.random() - 0.5) * 200,
  }))
  const simLinks = dolphinRelations.map((r) => ({
    source: r.endpoints[0].sourceClassId,
    target: r.endpoints[0].targetClassId,
  }))
  forceSimulation(simNodes)
    .force('link', forceLink(simLinks).id((d: any) => d.id).distance(140))
    .force('charge', forceManyBody().strength(-500))
    .force('center', forceCenter(600, 400))
    .force('collide', forceCollide(NODE_WIDTH / 2 + 20))
    .stop()
    .tick(300)

  const force: Record<string, { x: number; y: number }> = {}
  simNodes.forEach((n) => {
    force[n.id] = { x: n.x, y: n.y }
  })

  const edgeHandles: Record<string, { sourceHandle: string; targetHandle: string }> = {}
  dolphinRelations.forEach((r) => {
    r.endpoints.forEach((_, idx) => {
      const edgeId = r.endpoints.length > 1 ? `${r.id}-${idx}` : r.id
      edgeHandles[edgeId] = { sourceHandle: 'bottom-50', targetHandle: 'top-50' }
    })
  })
  enrichedClasses
    .filter((c) => c.parentClassId)
    .forEach((c) => {
      edgeHandles[`subclass-${c.id}`] = { sourceHandle: 'bottom-50', targetHandle: 'top-50' }
    })

  return { layered, force, edgeHandles, labelOffsets: {} }
}

let graphStateCache: GraphState | null = null

export function getDolphinGraphState(): GraphState {
  if (!graphStateCache) {
    graphStateCache = computeDolphinGraphState()
  }
  return graphStateCache
}
