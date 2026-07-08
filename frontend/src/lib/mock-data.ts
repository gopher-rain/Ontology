import type { Ontology, OntologyClass, Relation, Property, Instance, CategoryDef, GraphState, InferenceRule, ActionType } from '@/types'
import dagre from 'dagre'
import { forceSimulation, forceLink, forceManyBody, forceCenter, forceCollide } from 'd3-force'
import {
  naturalGasOntology,
  getNaturalGasClasses,
  getNaturalGasRelations,
  getNaturalGasProperties,
  getNaturalGasInstances,
  getNaturalGasActionTypes,
  getNaturalGasInferenceRules,
  getNaturalGasGraphState,
} from './natural-gas-ontology'
import {
  dolphinOntology,
  getDolphinClasses,
  getDolphinRelations,
  getDolphinProperties,
  getDolphinInstances,
  getDolphinActionTypes,
  getDolphinInferenceRules,
  getDolphinGraphState,
} from './dolphin-ontology'
import {
  financeOntology,
  getFinanceClasses,
  getFinanceRelations,
  getFinanceProperties,
  getFinanceInstances,
  getFinanceActionTypes,
  getFinanceInferenceRules,
  getFinanceGraphState,
} from './finance-ontology'

// === 本体数据 ===

export const mockOntologies: Ontology[] = [
  {
    id: 'ai-coding',
    name: 'AI Coding',
    description: 'Spec-Driven Development 全生命周期本体，覆盖需求、计划、任务、测试、实现全链路。',
    version: '1.0.0',
    status: 'published',
    icon: 'code',
    color: '#3b82f6',
    guide: '操作前必须先读取本体的 guide 字段，其中定义了所有工作流规则和执行约束。',
    categories: [
      { name: 'business', label: '业务产出', color: '#f97316' },
      { name: 'plan', label: '规划产物', color: '#22c55e' },
      { name: 'technical', label: '技术资产', color: '#3b82f6' },
      { name: 'steering', label: '方向控制', color: '#eab308' },
      { name: 'reflection', label: '反思沉淀', color: '#a855f7' },
      { name: 'compliance', label: '合规/异常', color: '#ef4444' },
      { name: 'template', label: '工具模板', color: '#6b7280' },
    ],
    createdAt: '2025-01-15',
    updatedAt: '2026-04-20',
  },
  {
    id: 'food-factory',
    name: '食品厂生产供应链',
    description: '覆盖食品厂从原料入库、生产加工、质量检验到成品出库的全链路供应链管理本体。',
    version: '1.0.0',
    status: 'published',
    icon: 'factory',
    color: '#a855f7',
    guide: '本本体支持生产调度、质量追溯和供应链优化决策。',
    categories: [
      { name: 'facility', label: '工厂设施', color: '#3b82f6' },
      { name: 'personnel', label: '人员组织', color: '#f97316' },
      { name: 'material', label: '物料配方', color: '#22c55e' },
      { name: 'document', label: '生产单据', color: '#eab308' },
      { name: 'quality', label: '质量管控', color: '#ef4444' },
    ],
    createdAt: '2025-06-01',
    updatedAt: '2026-05-12',
  },
  {
    id: 'aidlc',
    name: 'AIDLC',
    description: 'AI-Driven Development Life Cycle 本体，覆盖 Inception（需求分析与架构设计）、Construction（实现与测试）、Operations（部署与监控）三阶段自适应工作流。',
    version: '1.0.0',
    status: 'published',
    icon: 'layers',
    color: '#3b82f6',
    guide: '操作前必须先读取本体的 guide 字段，其中定义了所有工作流规则和执行约束。',
    categories: [
      { name: 'business', label: '业务产出', color: '#f97316' },
      { name: 'technical', label: '技术资产', color: '#3b82f6' },
      { name: 'plan', label: '规划产物', color: '#22c55e' },
    ],
    createdAt: '2025-03-10',
    updatedAt: '2026-03-01',
  },
  {
    id: 'soy-source',
    name: '酱油厂采购寻源本体',
    description: '面向酱油厂供应链物料采购寻源的知识本体，覆盖物料管理、上游原料成本穿透分析、供应商评估、价格报价与比价分析。',
    version: '1.0.0',
    status: 'published',
    icon: 'search',
    color: '#f59e0b',
    guide: '支持供应商评估和价格比价分析，可用于供应链优化决策。',
    categories: [
      { name: 'material', label: '物料管理', color: '#22c55e' },
      { name: 'supplier', label: '供应商', color: '#f97316' },
      { name: 'pricing', label: '价格报价', color: '#3b82f6' },
    ],
    createdAt: '2025-08-20',
    updatedAt: '2026-04-15',
  },
  {
    id: 'sel-onto',
    name: 'Software Engineering Lifecycle Ontology',
    description: '全软件工程生命周期本体：覆盖业务目标、需求分析、系统架构、应用实现、质量保障、持续交付和文档管理，支持需求-代码-文档一致性追踪。',
    version: '1.0.0',
    status: 'published',
    icon: 'book-open',
    color: '#a855f7',
    guide: '支持全流程追溯，可用于软件工程项目的全生命周期管理。',
    categories: [
      { name: 'business', label: '业务目标', color: '#f97316' },
      { name: 'architecture', label: '系统架构', color: '#8b5cf6' },
      { name: 'implementation', label: '应用实现', color: '#3b82f6' },
      { name: 'quality', label: '质量保障', color: '#22c55e' },
      { name: 'delivery', label: '持续交付', color: '#eab308' },
    ],
    createdAt: '2025-04-01',
    updatedAt: '2026-05-01',
  },
  {
    id: 'livestream-supply',
    name: '直播电商供应链 2.0',
    description: '覆盖直播电商从选品、招商、上播、订单、发货、结算到分佣的全链路供应链管理本体。',
    version: '1.0.0',
    status: 'published',
    icon: 'video',
    color: '#ef4444',
    guide: '支撑选品决策、达人管理、直播排期、销售跟踪、履约物流、财务结算的一体化运营。',
    categories: [
      { name: 'product', label: '商品选品', color: '#f97316' },
      { name: 'talent', label: '达人管理', color: '#ec4899' },
      { name: 'order', label: '订单履约', color: '#3b82f6' },
      { name: 'finance', label: '财务结算', color: '#22c55e' },
    ],
    createdAt: '2025-11-01',
    updatedAt: '2026-06-01',
  },
  {
    id: 'global-trade',
    name: 'Global Soybean & Sugar Trade Supply Chain Ontology',
    description: '从种植到清关的全链路大宗农产品贸易管理本体，支撑寻源、比对、采购、运输、清关的决策与追溯。',
    version: '1.0.0',
    status: 'published',
    icon: 'globe',
    color: '#22c55e',
    guide: '支持大宗农产品国际贸易的全流程管理，包括种植源头追溯和清关合规检查。',
    categories: [
      { name: 'sourcing', label: '寻源采购', color: '#f97316' },
      { name: 'logistics', label: '物流运输', color: '#3b82f6' },
      { name: 'customs', label: '清关合规', color: '#22c55e' },
      { name: 'trade', label: '贸易结算', color: '#a855f7' },
    ],
    createdAt: '2025-09-15',
    updatedAt: '2026-05-20',
  },
  naturalGasOntology,
  dolphinOntology,
  financeOntology,
]

// === AI Coding 本体的 Class 数据 ===

const aiCodingClasses: OntologyClass[] = [
  { id: 'ac-project', ontologyId: 'ai-coding', name: 'Project', label: '项目', description: '软件项目的顶层实体，承载所有业务产出、技术资产与规划产物的根节点，贯穿需求到交付的全生命周期', icon: 'Folder', iconColor: '#a78bfa', properties: [], parentClassId: undefined },
  { id: 'ac-idea', ontologyId: 'ai-coding', name: 'Idea', label: '创意', description: '未成形的创意或灵感，可来源于用户反馈、竞品分析或头脑风暴，需经过评审后才能转化为正式的 Feature 或 Spec', icon: 'Lightbulb', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ac-feature', ontologyId: 'ai-coding', name: 'Feature', label: '功能特性', description: '产品功能特性，定义了用户可见的系统行为能力，通常关联多个 Spec 并以 Epic 级别进行规划与追踪', icon: 'Sparkles', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ac-spec', ontologyId: 'ai-coding', name: 'Spec', label: '规格说明', description: '规格说明文档，是 AI Coding 工作流的核心枢纽，承载需求分析、执行计划、度量定义与门禁检查的全链路信息', icon: 'FileText', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ac-analysis', ontologyId: 'ai-coding', name: 'AnalysisReport', label: '分析报告', description: '需求分析报告，对 Spec 进行结构化拆解，识别模糊点、矛盾点与缺失依赖，并输出澄清问题与用户故事', icon: 'TrendingUp', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ac-clarify', ontologyId: 'ai-coding', name: 'ClarifyQuestion', label: '澄清问题', description: '澄清问题，在分析过程中标记需求中不明确的地方，需要产品方或利益相关者回答后方可继续推进', icon: 'HelpCircle', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ac-userstory', ontologyId: 'ai-coding', name: 'UserStory', label: '用户故事', description: '用户故事，以"作为...我希望...以便..."的格式描述用户价值，是敏捷开发中最小的可交付价值单元', icon: 'User', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ac-acceptance', ontologyId: 'ai-coding', name: 'AcceptanceScenario', label: '验收场景', description: '验收场景，采用 Given-When-Then 模式描述用户故事的具体验收条件，是测试用例生成的直接来源', icon: 'Check', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ac-plan', ontologyId: 'ai-coding', name: 'Plan', label: '执行计划', description: '执行计划，将 Spec 分解为可执行的任务集合，包含技术方案、接口契约、数据模型与架构决策', icon: 'Calendar', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-task', ontologyId: 'ai-coding', name: 'Task', label: '任务', description: '最小可执行工作单元，包含标题、优先级、截止日期与完成状态，可关联检查项、缺陷与测试用例', icon: 'ClipboardList', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-contract', ontologyId: 'ai-coding', name: 'Contract', label: '接口契约', description: '接口契约，定义 API 端点、请求方法、参数结构与响应格式，是前后端协作与自动化测试的可靠依据', icon: 'ScrollText', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-datamodel', ontologyId: 'ai-coding', name: 'DataModel', label: '数据模型', description: '数据模型，描述实体关系、字段约束与索引策略，是数据库设计与 ORM 映射的基础蓝图', icon: 'Database', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-adr', ontologyId: 'ai-coding', name: 'ADR', label: '架构决策', description: '架构决策记录，以结构化模板记录技术选型的背景、方案对比、最终决策与预期后果，支持未来回溯与审计', icon: 'Landmark', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-measurement', ontologyId: 'ai-coding', name: 'Measurement', label: '度量', description: '度量实体，存储某次度量的数值与单位，关联指标与维度以支持多维数据分析与趋势追踪', icon: 'BarChart3', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-metric', ontologyId: 'ai-coding', name: 'Metric', label: '指标', description: '指标定义，描述可量化的业务或技术指标，如代码覆盖率、部署频率、缺陷率等，是数据驱动决策的基础', icon: 'LineChart', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-dimension', ontologyId: 'ai-coding', name: 'Dimension', label: '维度', description: '分析维度，为指标提供切片视角，如按时间、按模块、按团队进行下钻分析，支持多维度交叉聚合', icon: 'Layers', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-testsuite', ontologyId: 'ai-coding', name: 'TestSuite', label: '测试套件', description: '测试套件，按功能模块或测试类型组织测试用例的容器，是执行测试与生成报告的最小调度单元', icon: 'Microscope', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ac-testcase', ontologyId: 'ai-coding', name: 'TestCase', label: '测试用例', description: '测试用例，包含前置条件、操作步骤与预期结果，是自动化测试脚本与手动测试执行的标准模板', icon: 'Microscope', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ac-testrun', ontologyId: 'ai-coding', name: 'TestRun', label: '测试运行', description: '测试运行记录，关联具体的测试用例与执行环境，记录运行状态、耗时与失败原因，支持回归分析', icon: 'Play', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ac-checklist', ontologyId: 'ai-coding', name: 'Checklist', label: '检查清单', description: '检查清单，用于任务完成前的质量把关，列出必须验证的关键项，确保交付物符合团队规范与质量标准', icon: 'List', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-checkitem', ontologyId: 'ai-coding', name: 'ChecklistItem', label: '检查项', description: '检查项，检查清单中的单个条目，可标记完成状态，支持添加备注与关联证据链接', icon: 'Square', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ac-bug', ontologyId: 'ai-coding', name: 'Bug', label: '缺陷', description: '软件缺陷，记录系统中不符合预期的行为，包含严重程度、复现步骤与影响范围，需关联测试用例以建立完整追溯链', icon: 'Bug', iconColor: '#ef4444', properties: [], parentClassId: undefined },
  { id: 'ac-compliance', ontologyId: 'ai-coding', name: 'ComplianceViolation', label: '合规违规', description: '合规违规记录，标记分析过程中发现的规范违反项，如命名不规范、缺少必要注释或架构约束被破坏', icon: 'AlertTriangle', iconColor: '#ef4444', properties: [], parentClassId: undefined },
  { id: 'ac-steering', ontologyId: 'ai-coding', name: 'Steering', label: '方向控制', description: '方向控制决策，记录项目关键节点的方向性选择，如技术栈切换、架构调整或范围变更，需附理由与影响评估', icon: 'Target', iconColor: '#eab308', properties: [], parentClassId: undefined },
  { id: 'ac-reflection', ontologyId: 'ai-coding', name: 'Reflection', label: '反思', description: '阶段反思记录，对已完成的工作进行结构化复盘，总结做得好的、做得不好的与改进建议，驱动团队持续成长', icon: 'BookOpen', iconColor: '#a855f7', properties: [], parentClassId: undefined },
  { id: 'ac-jenkinsjob', ontologyId: 'ai-coding', name: 'JenkinsJob', label: 'Jenkins任务', description: 'Jenkins 持续集成任务定义，包含构建触发条件、执行脚本与后置操作，是 CI/CD 流水线的基础配置单元', icon: 'Wrench', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ac-jenkinsbuild', ontologyId: 'ai-coding', name: 'JenkinsBuild', label: 'Jenkins构建', description: 'Jenkins 构建执行记录，记录每次构建的触发原因、构建编号、各阶段耗时与最终结果，支持历史追溯与趋势分析', icon: 'Hammer', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ac-jenkinsbuildlog', ontologyId: 'ai-coding', name: 'JenkinsBuildLog', label: '构建日志', description: 'Jenkins 构建日志详情，包含控制台输出、错误堆栈与警告信息，是排查构建失败问题的第一手资料', icon: 'File', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ac-servicelog', ontologyId: 'ai-coding', name: 'ServiceLog', label: '服务日志', description: '服务运行日志，记录应用服务的运行时信息，包括请求处理、错误告警与性能指标，支持实时监控与故障定位', icon: 'BarChart3', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ac-antd', ontologyId: 'ai-coding', name: 'AntdComponent', label: 'Antd组件', description: 'Ant Design 组件资源，项目中使用的 UI 组件库实例，包含组件名称、版本、使用位置与定制化配置信息', icon: 'Puzzle', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ac-command', ontologyId: 'ai-coding', name: 'Command', label: '命令', description: '可执行命令，封装了具体的自动化操作逻辑，如部署、测试、归档等，是 AI Coding 工作流中任务执行的实际载体', icon: 'Terminal', iconColor: '#6b7280', properties: [], parentClassId: undefined },
  { id: 'ac-template', ontologyId: 'ai-coding', name: 'Template', label: '模板', description: '文档模板，为各类产出物提供标准化的结构框架，确保团队输出一致、减少重复配置工作', icon: 'Clipboard', iconColor: '#6b7280', properties: [], parentClassId: undefined },
  { id: 'ac-execution', ontologyId: 'ai-coding', name: 'ExecutionLog', label: '执行日志', description: '命令执行日志，记录每条命令的运行时间、参数、输出与异常信息，是实现全链路追踪与审计的关键数据', icon: 'Play', iconColor: '#6b7280', properties: [], parentClassId: undefined },
  { id: 'ac-gatecheck', ontologyId: 'ai-coding', name: 'GateCheck', label: '门禁检查', description: '门禁检查节点，在 Spec 生命周期的关键节点设置质量关卡，未通过检查则无法流转到下一阶段', icon: 'Lock', iconColor: '#eab308', properties: [], parentClassId: undefined },
  { id: 'ac-archive', ontologyId: 'ai-coding', name: 'ArchiveReport', label: '归档报告', description: '归档报告，在项目或阶段结束时生成，汇总所有产出物、度量数据与经验教训，作为项目关闭的正式交付物', icon: 'Archive', iconColor: '#6b7280', properties: [], parentClassId: undefined },
]

// === AI Coding 本体的 Relation 数据 ===

const aiCodingRelations: Relation[] = [
  { id: 'rel-1', ontologyId: 'ai-coding', name: 'hasIdea', description: '项目包含创意', endpoints: [{ sourceClassId: 'ac-project', targetClassId: 'ac-idea' }], properties: ['InvFunc'] },
  { id: 'rel-2', ontologyId: 'ai-coding', name: 'hasFeature', description: '项目包含功能', endpoints: [{ sourceClassId: 'ac-project', targetClassId: 'ac-feature' }], properties: ['InvFunc'] },
  { id: 'rel-3', ontologyId: 'ai-coding', name: 'hasJenkinsJob', description: '项目有 Jenkins 任务', endpoints: [{ sourceClassId: 'ac-project', targetClassId: 'ac-jenkinsjob' }], properties: ['InvFunc'] },
  { id: 'rel-4', ontologyId: 'ai-coding', name: 'generatesSpec', description: 'Idea 生成 Spec', endpoints: [{ sourceClassId: 'ac-idea', targetClassId: 'ac-spec' }], properties: ['Functional'] },
  { id: 'rel-5', ontologyId: 'ai-coding', name: 'generatesSpec', description: 'Feature 生成 Spec', endpoints: [{ sourceClassId: 'ac-feature', targetClassId: 'ac-spec' }], properties: ['Functional'] },
  { id: 'rel-6', ontologyId: 'ai-coding', name: 'hasAnalysis', description: 'Spec 的分析报告', endpoints: [{ sourceClassId: 'ac-spec', targetClassId: 'ac-analysis' }], properties: ['InvFunc'] },
  { id: 'rel-7', ontologyId: 'ai-coding', name: 'hasClarification', description: 'Spec 的澄清问题', endpoints: [{ sourceClassId: 'ac-spec', targetClassId: 'ac-clarify' }], properties: ['InvFunc'] },
  { id: 'rel-8', ontologyId: 'ai-coding', name: 'hasPlan', description: 'Spec 的执行计划', endpoints: [{ sourceClassId: 'ac-spec', targetClassId: 'ac-plan' }], properties: ['InvFunc'] },
  { id: 'rel-9', ontologyId: 'ai-coding', name: 'hasTask', description: 'Plan 包含任务', endpoints: [{ sourceClassId: 'ac-plan', targetClassId: 'ac-task' }], properties: ['InvFunc'] },
  { id: 'rel-10', ontologyId: 'ai-coding', name: 'hasContract', description: 'Plan 的接口契约', endpoints: [{ sourceClassId: 'ac-plan', targetClassId: 'ac-contract' }], properties: ['InvFunc'] },
  { id: 'rel-11', ontologyId: 'ai-coding', name: 'hasDataModel', description: 'Plan 的数据模型', endpoints: [{ sourceClassId: 'ac-plan', targetClassId: 'ac-datamodel' }], properties: ['InvFunc'] },
  { id: 'rel-12', ontologyId: 'ai-coding', name: 'hasADR', description: 'Plan 的架构决策', endpoints: [{ sourceClassId: 'ac-plan', targetClassId: 'ac-adr' }], properties: ['InvFunc'] },
  { id: 'rel-13', ontologyId: 'ai-coding', name: 'hasUserStory', description: 'Analysis 生成用户故事', endpoints: [{ sourceClassId: 'ac-analysis', targetClassId: 'ac-userstory' }], properties: ['InvFunc'] },
  { id: 'rel-14', ontologyId: 'ai-coding', name: 'hasUserStory', description: 'Clarify 生成用户故事', endpoints: [{ sourceClassId: 'ac-clarify', targetClassId: 'ac-userstory' }], properties: ['InvFunc'] },
  { id: 'rel-15', ontologyId: 'ai-coding', name: 'hasAcceptance', description: 'UserStory 的验收场景', endpoints: [{ sourceClassId: 'ac-userstory', targetClassId: 'ac-acceptance' }], properties: ['InvFunc'] },
  { id: 'rel-16', ontologyId: 'ai-coding', name: 'hasTestSuite', description: 'UserStory 的测试套件', endpoints: [{ sourceClassId: 'ac-userstory', targetClassId: 'ac-testsuite' }], properties: ['InvFunc'] },
  { id: 'rel-17', ontologyId: 'ai-coding', name: 'hasTestSuite', description: 'Plan 的测试套件', endpoints: [{ sourceClassId: 'ac-plan', targetClassId: 'ac-testsuite' }], properties: ['InvFunc'] },
  { id: 'rel-18', ontologyId: 'ai-coding', name: 'hasTestCase', description: 'TestSuite 的测试用例', endpoints: [{ sourceClassId: 'ac-testsuite', targetClassId: 'ac-testcase' }], properties: ['InvFunc'] },
  { id: 'rel-19', ontologyId: 'ai-coding', name: 'hasTestCase', description: 'Acceptance 生成测试用例', endpoints: [{ sourceClassId: 'ac-acceptance', targetClassId: 'ac-testcase' }], properties: ['InvFunc'] },
  { id: 'rel-20', ontologyId: 'ai-coding', name: 'hasTestRun', description: 'TestCase 的测试运行', endpoints: [{ sourceClassId: 'ac-testcase', targetClassId: 'ac-testrun' }], properties: ['InvFunc'] },
  { id: 'rel-21', ontologyId: 'ai-coding', name: 'hasChecklist', description: 'Plan 的检查清单', endpoints: [{ sourceClassId: 'ac-plan', targetClassId: 'ac-checklist' }], properties: ['InvFunc'] },
  { id: 'rel-22', ontologyId: 'ai-coding', name: 'hasCheckItem', description: 'Checklist 的检查项', endpoints: [{ sourceClassId: 'ac-checklist', targetClassId: 'ac-checkitem' }], properties: ['InvFunc'] },
  { id: 'rel-23', ontologyId: 'ai-coding', name: 'hasCheckItem', description: 'Task 的检查项', endpoints: [{ sourceClassId: 'ac-task', targetClassId: 'ac-checkitem' }], properties: ['InvFunc'] },
  { id: 'rel-24', ontologyId: 'ai-coding', name: 'hasBug', description: 'Task 的缺陷', endpoints: [{ sourceClassId: 'ac-task', targetClassId: 'ac-bug' }], properties: ['InvFunc'] },
  { id: 'rel-25', ontologyId: 'ai-coding', name: 'hasBuild', description: 'JenkinsJob 触发构建', endpoints: [{ sourceClassId: 'ac-jenkinsjob', targetClassId: 'ac-jenkinsbuild' }], properties: ['InvFunc'] },
  { id: 'rel-26', ontologyId: 'ai-coding', name: 'hasMetric', description: 'Measurement 的指标', endpoints: [{ sourceClassId: 'ac-measurement', targetClassId: 'ac-metric' }], properties: ['InvFunc'] },
  { id: 'rel-27', ontologyId: 'ai-coding', name: 'hasDimension', description: 'Metric 的维度', endpoints: [{ sourceClassId: 'ac-metric', targetClassId: 'ac-dimension' }], properties: ['InvFunc'] },
  { id: 'rel-28', ontologyId: 'ai-coding', name: 'hasCompliance', description: 'Analysis 的合规违规', endpoints: [{ sourceClassId: 'ac-analysis', targetClassId: 'ac-compliance' }], properties: ['InvFunc'] },
]

// === AI Coding 本体的 Property 数据 ===

const aiCodingProperties: Property[] = [
  { id: 'prop-1', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-project', required: true }], name: 'name', description: '项目名称', dataType: 'text' },
  { id: 'prop-2', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-project', required: false }], name: 'description', description: '项目描述', dataType: 'text' },
  { id: 'prop-3', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-spec', required: true }], name: 'title', description: '规格标题', dataType: 'text' },
  { id: 'prop-4', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-spec', required: true }], name: 'status', description: '规格状态', dataType: 'text' },
  { id: 'prop-5', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-task', required: true }], name: 'title', description: '任务标题', dataType: 'text' },
  { id: 'prop-6', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-task', required: false }], name: 'priority', description: '优先级', dataType: 'text' },
  { id: 'prop-7', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-task', required: false }], name: 'deadline', description: '截止日期', dataType: 'date' },
  { id: 'prop-8', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-bug', required: true }], name: 'severity', description: '严重程度', dataType: 'text' },
  { id: 'prop-9', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-bug', required: false }], name: 'reproducible', description: '是否可复现', dataType: 'boolean' },
  { id: 'prop-10', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-testcase', required: true }], name: 'expectedResult', description: '预期结果', dataType: 'text' },
  { id: 'prop-11', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-measurement', required: true }], name: 'value', description: '度量值', dataType: 'decimal' },
  { id: 'prop-12', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-measurement', required: false }], name: 'unit', description: '单位', dataType: 'text' },
  { id: 'prop-13', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-contract', required: true }], name: 'endpoint', description: '接口地址', dataType: 'text' },
  { id: 'prop-14', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-contract', required: true }], name: 'method', description: '请求方法', dataType: 'text' },
  { id: 'prop-15', ontologyId: 'ai-coding', bindings: [{ classId: 'ac-datamodel', required: true }], name: 'schema', description: '数据模式', dataType: 'text' },
]

// === AI Coding 本体的 Instance 数据 ===

const aiCodingInstances: Instance[] = [
  // === 跨类实例（带关系） ===
  { id: 'inst-proj-1', ontologyId: 'ai-coding', classId: 'ac-project', name: 'Ontology Platform', description: '本体编辑器平台项目', properties: { name: 'Ontology Platform', description: '本体编辑器平台项目' }, relations: [
    { relationId: 'rel-1', targetInstanceId: 'inst-idea-1' },
    { relationId: 'rel-2', targetInstanceId: 'inst-feat-1' },
    { relationId: 'rel-3', targetInstanceId: 'inst-jenkins-1' },
  ], createdAt: '2025-06-01', updatedAt: '2026-04-01' },
  { id: 'inst-idea-1', ontologyId: 'ai-coding', classId: 'ac-idea', name: '图可视化实例探索', description: '在图视图中选中实例后高亮关联节点', properties: {}, relations: [
    { relationId: 'rel-4', targetInstanceId: 'inst-spec-1' },
  ], createdAt: '2025-06-15', updatedAt: '2026-04-01' },
  { id: 'inst-feat-1', ontologyId: 'ai-coding', classId: 'ac-feature', name: '实例感知拓扑图', description: '实例列表页支持拓扑图视图，可按实例筛选', properties: {}, relations: [
    { relationId: 'rel-5', targetInstanceId: 'inst-spec-2' },
  ], createdAt: '2025-07-01', updatedAt: '2026-04-01' },
  { id: 'inst-spec-1', ontologyId: 'ai-coding', classId: 'ac-spec', name: 'InstancesPage Graph Refactor', description: '重构实例页图视图，复用 Class 图并叠加实例聚焦', properties: { title: 'InstancesPage Graph Refactor', status: 'in-progress' }, relations: [
    { relationId: 'rel-8', targetInstanceId: 'inst-plan-1' },
  ], createdAt: '2025-08-01', updatedAt: '2026-04-01' },
  { id: 'inst-spec-2', ontologyId: 'ai-coding', classId: 'ac-spec', name: 'Instance-aware Graph View', description: '拓扑图支持实例维度的筛选与高亮', properties: { title: 'Instance-aware Graph View', status: 'draft' }, relations: [], createdAt: '2025-09-01', updatedAt: '2026-04-01' },
  { id: 'inst-plan-1', ontologyId: 'ai-coding', classId: 'ac-plan', name: 'Q3 执行计划', description: '第三季度迭代计划', properties: {}, relations: [
    { relationId: 'rel-9', targetInstanceId: 'inst-task-1' },
    { relationId: 'rel-9', targetInstanceId: 'inst-task-2' },
    { relationId: 'rel-9', targetInstanceId: 'inst-task-3' },
    { relationId: 'rel-10', targetInstanceId: 'inst-contract-1' },
    { relationId: 'rel-11', targetInstanceId: 'inst-datamodel-1' },
  ], createdAt: '2025-10-01', updatedAt: '2026-04-01' },
  { id: 'inst-task-1', ontologyId: 'ai-coding', classId: 'ac-task', name: '添加跨类实例数据', description: '在 mock-data 中补充 ai-coding 的跨类实例', properties: { title: '添加跨类实例数据', priority: 'high', deadline: '2026-07-15' }, relations: [], createdAt: '2025-10-15', updatedAt: '2026-04-01' },
  { id: 'inst-task-2', ontologyId: 'ai-coding', classId: 'ac-task', name: '实现实例选中逻辑', description: 'TopBar 搜索选中实例时联动图视图', properties: { title: '实现实例选中逻辑', priority: 'high', deadline: '2026-07-20' }, relations: [], createdAt: '2025-11-01', updatedAt: '2026-04-01' },
  { id: 'inst-task-3', ontologyId: 'ai-coding', classId: 'ac-task', name: '实现高亮/变暗效果', description: '选中实例后高亮关联节点，变暗无关节点', properties: { title: '实现高亮/变暗效果', priority: 'medium', deadline: '2026-07-25' }, relations: [], createdAt: '2025-11-15', updatedAt: '2026-04-01' },
  { id: 'inst-contract-1', ontologyId: 'ai-coding', classId: 'ac-contract', name: 'GET /api/instances/:id/graph', description: '获取实例关联图数据接口', properties: { endpoint: '/api/instances/:id/graph', method: 'GET' }, relations: [], createdAt: '2025-12-01', updatedAt: '2026-04-01' },
  { id: 'inst-datamodel-1', ontologyId: 'ai-coding', classId: 'ac-datamodel', name: 'InstanceGraphCache', description: '实例图缓存数据模型', properties: { schema: 'InstanceGraphCache { id, focusInstanceId, relatedNodes[] }' }, relations: [], createdAt: '2025-12-15', updatedAt: '2026-04-01' },
  { id: 'inst-jenkins-1', ontologyId: 'ai-coding', classId: 'ac-jenkinsjob', name: 'ontology-platform-ci', description: 'CI 构建任务', properties: {}, relations: [
    { relationId: 'rel-25', targetInstanceId: 'inst-build-1' },
  ], createdAt: '2026-01-01', updatedAt: '2026-04-01' },
  { id: 'inst-build-1', ontologyId: 'ai-coding', classId: 'ac-jenkinsbuild', name: 'Build #142', description: '最新一次成功构建', properties: {}, relations: [], createdAt: '2026-01-15', updatedAt: '2026-04-01' },
  // === 原 Command 实例（保留） ===
  { id: 'inst-1', ontologyId: 'ai-coding', classId: 'ac-command', name: 'tasks', description: '任务分解命令',  properties: {}, relations: [], createdAt: '2025-06-01', updatedAt: '2026-04-01' },
  { id: 'inst-2', ontologyId: 'ai-coding', classId: 'ac-command', name: 'implement', description: '实现命令',  properties: {}, relations: [], createdAt: '2025-06-01', updatedAt: '2026-04-01' },
  { id: 'inst-3', ontologyId: 'ai-coding', classId: 'ac-command', name: 'deploy', description: '部署命令：触发 Jenkins 构建并部署指定服务到目标环境',  properties: {}, relations: [], createdAt: '2025-07-01', updatedAt: '2026-04-15' },
  { id: 'inst-4', ontologyId: 'ai-coding', classId: 'ac-command', name: 'archive', description: '归档命令：检查代码与制品一致性，把代码源移交给归档',  properties: {}, relations: [], createdAt: '2025-08-01', updatedAt: '2026-03-01' },
  { id: 'inst-5', ontologyId: 'ai-coding', classId: 'ac-command', name: 'extract-standards', description: '从现有项目代码中逆向提取编码规范、架构规范、UI 规范',  properties: {}, relations: [], createdAt: '2025-09-01', updatedAt: '2026-02-01' },
  { id: 'inst-6', ontologyId: 'ai-coding', classId: 'ac-command', name: 'prioritize', description: '优先级排序命令：使用 MoSCoW 分类和 RICE 评分对 Spec 进行优先级排序',  properties: {}, relations: [], createdAt: '2025-10-01', updatedAt: '2026-05-01' },
  { id: 'inst-7', ontologyId: 'ai-coding', classId: 'ac-command', name: 'reverse', description: '逆向工程命令：从现有代码库提取需求，创建 Ontology 实体',  properties: {}, relations: [], createdAt: '2025-11-01', updatedAt: '2026-04-01' },
  { id: 'inst-8', ontologyId: 'ai-coding', classId: 'ac-command', name: 'propagate', description: '变更传播命令：当发生技术选型、需求或设计变更时，沿依赖链传播更新',  properties: {}, relations: [], createdAt: '2025-12-01', updatedAt: '2026-03-15' },
  { id: 'inst-9', ontologyId: 'ai-coding', classId: 'ac-command', name: 'bug', description: '录入 Bug 并建立完整测试链关系（TestCase → TestRun → Bug）',  properties: {}, relations: [], createdAt: '2026-01-01', updatedAt: '2026-04-01' },
  { id: 'inst-10', ontologyId: 'ai-coding', classId: 'ac-command', name: 'checklist', description: '管理检查清单',  properties: {}, relations: [], createdAt: '2026-01-15', updatedAt: '2026-04-01' },
  { id: 'inst-11', ontologyId: 'ai-coding', classId: 'ac-command', name: 'taskstoissues', description: '将 Task 同步为 GitHub Issues',  properties: {}, relations: [], createdAt: '2026-02-01', updatedAt: '2026-04-01' },
  { id: 'inst-12', ontologyId: 'ai-coding', classId: 'ac-command', name: 'constitution', description: '管理项目宪法规则',  properties: {}, relations: [], createdAt: '2026-02-15', updatedAt: '2026-04-01' },
  { id: 'inst-13', ontologyId: 'ai-coding', classId: 'ac-command', name: 'status', description: '只读命令：检查 Spec 全链路工作流完成状态，覆盖实现、测试、部署各阶段',  properties: {}, relations: [], createdAt: '2026-03-01', updatedAt: '2026-04-01' },
  { id: 'inst-14', ontologyId: 'ai-coding', classId: 'ac-command', name: 'reflect', description: '阶段反思命令：对任意阶段产出进行结构化反思，生成 Reflection 记录',  properties: {}, relations: [], createdAt: '2026-03-15', updatedAt: '2026-04-01' },
  { id: 'inst-15', ontologyId: 'ai-coding', classId: 'ac-command', name: 'testcase', description: '从 AcceptanceScenario 生成具体 TestCase 实例',  properties: {}, relations: [], createdAt: '2026-04-01', updatedAt: '2026-04-15' },
  { id: 'inst-16', ontologyId: 'ai-coding', classId: 'ac-command', name: 'analyze', description: '分析命令',  properties: {}, relations: [], createdAt: '2026-04-01', updatedAt: '2026-04-01' },
]

// === 食品厂生产供应链本体的数据 ===

const foodFactoryClasses: OntologyClass[] = [
  { id: 'ff-factory', ontologyId: 'food-factory', name: 'Factory', label: '厂房', description: '生产厂房实体，是食品生产的物理场所，包含多条生产线与仓储设施，需满足食品安全卫生标准与消防规范', icon: 'Factory', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ff-equipment', ontologyId: 'food-factory', name: 'Equipment', label: '设备', description: '工厂设备的抽象基类，定义所有设备共有的属性与行为，如资产编号、购入日期、维护周期等', icon: 'Wrench', iconColor: '#3b82f6', properties: [], parentClassId: undefined },
  { id: 'ff-warehouse', ontologyId: 'food-factory', name: 'Warehouse', label: '仓库', description: '原料与成品仓库，按温湿度分区管理，支持先进先出批次追踪，实时监控库存水位与保质期预警', icon: 'Package', iconColor: '#3b82f6', properties: [], parentClassId: 'ff-equipment' },
  { id: 'ff-prodline', ontologyId: 'food-factory', name: 'ProductionLine', label: '生产流水线', description: '生产流水线设备组，包含预处理、成型、烘烤、包装等工段，可配置运行参数并记录故障与维护日志', icon: 'Settings', iconColor: '#3b82f6', properties: [], parentClassId: 'ff-equipment' },
  { id: 'ff-person', ontologyId: 'food-factory', name: 'Person', label: '人员', description: '工厂人员的抽象基类，定义所有人员共有的属性，如姓名、工号、联系方式、入职日期等', icon: 'UserRound', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ff-worker', ontologyId: 'food-factory', name: 'Worker', label: '工人', description: '一线生产工人，拥有岗位技能认证与健康证信息，按班组分配，操作特定工段设备并参与质量抽检', icon: 'User', iconColor: '#f97316', properties: [], parentClassId: 'ff-person' },
  { id: 'ff-workteam', ontologyId: 'food-factory', name: 'WorkTeam', label: '班组', description: '生产班组，由多名工人组成，按排班计划轮换，负责特定流水线在班次内的产量、质量与安全目标', icon: 'Users', iconColor: '#f97316', properties: [], parentClassId: undefined },
  { id: 'ff-shiftschedule', ontologyId: 'food-factory', name: 'ShiftSchedule', label: '排班计划', description: '排班计划，定义各班组在时间轴上的轮换安排，包括白班、夜班与节假日值班，支持临时调班与加班审批', icon: 'CalendarDays', iconColor: '#f97316', properties: [], parentClassId: 'ff-document' },
  { id: 'ff-foodproduct', ontologyId: 'food-factory', name: 'FoodProduct', label: '食品产品', description: '食品产品，定义了最终成品的名称、规格、保质期与存储条件，关联配方与生产工单，是供应链追溯的核心节点', icon: 'Utensils', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ff-document', ontologyId: 'food-factory', name: 'Document', label: '单据', description: '工厂单据的抽象基类，定义所有单据共有的属性，如编号、创建时间、审批状态、归档标记等', icon: 'FileText', iconColor: '#eab308', properties: [], parentClassId: undefined },
  { id: 'ff-recipe', ontologyId: 'food-factory', name: 'Recipe', label: '配方', description: '产品配方，定义了食品的原料配比、工艺参数与工序流程，是生产执行与质量控制的基准文件', icon: 'ClipboardList', iconColor: '#22c55e', properties: [], parentClassId: 'ff-document' },
  { id: 'ff-recipeitem', ontologyId: 'food-factory', name: 'RecipeItem', label: '配方明细', description: '配方明细条目，记录每种原料的名称、用量、品牌规格与供应商来源，支持批次追溯与成本核算', icon: 'FileText', iconColor: '#22c55e', properties: [], parentClassId: undefined },
  { id: 'ff-prodorder', ontologyId: 'food-factory', name: 'ProductionOrder', label: '生产工单', description: '生产工单，下达给流水线的生产指令，包含产品、数量、批次号与交付截止日期，是生产执行与质检的关联纽带', icon: 'FileText', iconColor: '#eab308', properties: [], parentClassId: 'ff-document' },
  { id: 'ff-faultrecord', ontologyId: 'food-factory', name: 'FaultRecord', label: '故障记录', description: '设备故障记录，登记流水线发生故障的时间、现象、原因分析与维修措施，用于设备可靠性分析与预防性维护计划', icon: 'AlertTriangle', iconColor: '#ef4444', properties: [], parentClassId: 'ff-document' },
  { id: 'ff-quality', ontologyId: 'food-factory', name: 'QualityInspection', label: '质检记录', description: '质量检验记录，对生产过程中的半成品或成品进行抽样检测，记录检测项目、结果与判定结论，不合格品需触发召回流程', icon: 'Search', iconColor: '#ef4444', properties: [], parentClassId: 'ff-document' },
]

const foodFactoryRelations: Relation[] = [
  // === 仓库 → 厂房 ===
  { id: 'ff-rel-1', ontologyId: 'food-factory', name: 'belongsToFactory', description: '仓库属于厂房', endpoints: [{ sourceClassId: 'ff-warehouse', targetClassId: 'ff-factory' }], properties: ['Functional'] },

  // === 厂房 ↔ 流水线（平行边） ===
  { id: 'ff-rel-2', ontologyId: 'food-factory', name: 'hasProductionLine', description: '厂房拥有流水线', endpoints: [{ sourceClassId: 'ff-factory', targetClassId: 'ff-prodline' }], properties: ['InvFunc'] },
  { id: 'ff-rel-2b', ontologyId: 'food-factory', name: 'managesLine', description: '厂房管理流水线', endpoints: [{ sourceClassId: 'ff-factory', targetClassId: 'ff-prodline' }], properties: ['InvFunc'] },
  { id: 'ff-rel-2c', ontologyId: 'food-factory', name: 'inspectsLine', description: '厂房巡检流水线', endpoints: [{ sourceClassId: 'ff-factory', targetClassId: 'ff-prodline' }], properties: ['InvFunc'] },

  // === 流水线 → 班组 ===
  { id: 'ff-rel-3', ontologyId: 'food-factory', name: 'assignedTeam', description: '流水线分配班组', endpoints: [{ sourceClassId: 'ff-prodline', targetClassId: 'ff-workteam' }], properties: ['InvFunc'] },

  // === 班组 ↔ 工人（平行边） ===
  { id: 'ff-rel-4', ontologyId: 'food-factory', name: 'hasMember', description: '班组包含工人', endpoints: [{ sourceClassId: 'ff-workteam', targetClassId: 'ff-worker' }], properties: [] },
  { id: 'ff-rel-4b', ontologyId: 'food-factory', name: 'supervisedBy', description: '工人受组长监管', endpoints: [{ sourceClassId: 'ff-workteam', targetClassId: 'ff-worker' }], properties: ['Functional'] },

  // === 班组 → 排班计划 ===
  { id: 'ff-rel-5', ontologyId: 'food-factory', name: 'hasSchedule', description: '班组排班计划', endpoints: [{ sourceClassId: 'ff-workteam', targetClassId: 'ff-shiftschedule' }], properties: ['InvFunc'] },

  // === 流水线 ↔ 生产工单（平行边） ===
  { id: 'ff-rel-6', ontologyId: 'food-factory', name: 'executesOrder', description: '流水线执行生产工单', endpoints: [{ sourceClassId: 'ff-prodline', targetClassId: 'ff-prodorder' }], properties: ['InvFunc'] },
  { id: 'ff-rel-6b', ontologyId: 'food-factory', name: 'reportsProgress', description: '流水线报工进度', endpoints: [{ sourceClassId: 'ff-prodline', targetClassId: 'ff-prodorder' }], properties: ['InvFunc'] },

  // === 食品产品 → 配方 ===
  { id: 'ff-rel-7', ontologyId: 'food-factory', name: 'hasRecipe', description: '食品包含配方', endpoints: [{ sourceClassId: 'ff-foodproduct', targetClassId: 'ff-recipe' }], properties: ['InvFunc'] },

  // === 配方 → 配方明细 ===
  { id: 'ff-rel-8', ontologyId: 'food-factory', name: 'hasRecipeItem', description: '配方包含配方明细', endpoints: [{ sourceClassId: 'ff-recipe', targetClassId: 'ff-recipeitem' }], properties: ['InvFunc'] },

  // === 流水线 → 故障记录 ===
  { id: 'ff-rel-9', ontologyId: 'food-factory', name: 'hasFaultRecord', description: '流水线故障记录', endpoints: [{ sourceClassId: 'ff-prodline', targetClassId: 'ff-faultrecord' }], properties: ['InvFunc'] },

  // === 质检 ↔ 生产工单（双向） ===
  { id: 'ff-rel-10', ontologyId: 'food-factory', name: 'inspectedOrder', description: '质检记录对应的生产工单', endpoints: [{ sourceClassId: 'ff-quality', targetClassId: 'ff-prodorder' }], properties: ['Functional'] },
  { id: 'ff-rel-10b', ontologyId: 'food-factory', name: 'requiresInspection', description: '生产工单需要质检', endpoints: [{ sourceClassId: 'ff-prodorder', targetClassId: 'ff-quality' }], properties: ['InvFunc'] },

  // === 工人自关联（汇报关系） ===
  { id: 'ff-rel-11', ontologyId: 'food-factory', name: 'reportsTo', description: '工人汇报给上级', endpoints: [{ sourceClassId: 'ff-worker', targetClassId: 'ff-worker' }], properties: ['Functional'] },

  // === 厂房 → 仓库（反向） ===
  { id: 'ff-rel-12', ontologyId: 'food-factory', name: 'managesWarehouse', description: '厂房管理仓库', endpoints: [{ sourceClassId: 'ff-factory', targetClassId: 'ff-warehouse' }], properties: ['InvFunc'] },

  // === 食品产品 → 生产工单 ===
  { id: 'ff-rel-13', ontologyId: 'food-factory', name: 'producedBy', description: '产品由工单生产', endpoints: [{ sourceClassId: 'ff-foodproduct', targetClassId: 'ff-prodorder' }], properties: ['InvFunc'] },
]

const foodFactoryProperties: Property[] = [
  { id: 'ff-prop-1', ontologyId: 'food-factory', bindings: [{ classId: 'ff-factory', required: true }], name: 'factoryName', description: '厂房名称', dataType: 'text' },
  { id: 'ff-prop-2', ontologyId: 'food-factory', bindings: [{ classId: 'ff-factory', required: true }], name: 'factoryAddress', description: '厂房地址', dataType: 'text' },
  { id: 'ff-prop-3', ontologyId: 'food-factory', bindings: [{ classId: 'ff-warehouse', required: false }], name: 'currentLoad', description: '当前存储量', dataType: 'decimal' },
  { id: 'ff-prop-4', ontologyId: 'food-factory', bindings: [{ classId: 'ff-worker', required: false }], name: 'contactPerson', description: '联系人', dataType: 'text' },
  { id: 'ff-prop-5', ontologyId: 'food-factory', bindings: [{ classId: 'ff-worker', required: false }], name: 'contactPhone', description: '联系电话', dataType: 'text' },
  { id: 'ff-prop-6', ontologyId: 'food-factory', bindings: [{ classId: 'ff-prodorder', required: true }], name: 'deadline', description: '交付截止日期', dataType: 'date' },
  { id: 'ff-prop-7', ontologyId: 'food-factory', bindings: [{ classId: 'ff-prodorder', required: true }], name: 'batchNumber', description: '批次号', dataType: 'integer' },
  { id: 'ff-prop-8', ontologyId: 'food-factory', bindings: [{ classId: 'ff-recipeitem', required: false }], name: 'expiryDate', description: '原料过期日期', dataType: 'date' },
  { id: 'ff-prop-9', ontologyId: 'food-factory', bindings: [{ classId: 'ff-prodline', required: false }], name: 'isActive', description: '是否激活', dataType: 'boolean' },
  { id: 'ff-prop-10', ontologyId: 'food-factory', bindings: [{ classId: 'ff-worker', required: false }], name: 'deliveryLeadTime', description: '供应商交货前置时间', dataType: 'text' },
]

const foodFactoryInstances: Instance[] = [
  // === 厂房 ===
  { id: 'ff-inst-factory-1', ontologyId: 'food-factory', classId: 'ff-factory', name: '一号厂房', description: '主要生产车间，占地 5000m²，配备饼干、面包两条产线',  properties: { factoryName: '一号厂房', factoryAddress: '工业园区A区1号' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-factory-2', ontologyId: 'food-factory', classId: 'ff-factory', name: '二号厂房', description: '扩建车间，占地 3000m²，配备蛋糕、膨化食品两条产线',  properties: { factoryName: '二号厂房', factoryAddress: '工业园区A区3号' }, relations: [], createdAt: '2025-09-01', updatedAt: '2026-05-01' },

  // === 仓库 ===
  { id: 'ff-inst-wh-1', ontologyId: 'food-factory', classId: 'ff-warehouse', name: '原料仓A', description: '面粉、糖类干货原料存储，恒温 25°C，湿度 ≤60%',  properties: { currentLoad: 85.5 }, relations: [{ relationId: 'ff-rel-1', targetInstanceId: 'ff-inst-factory-1' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-wh-2', ontologyId: 'food-factory', classId: 'ff-warehouse', name: '成品仓B', description: '成品暂存区，支持先进先出批次管理，最大容量 5000 箱',  properties: { currentLoad: 42.0 }, relations: [{ relationId: 'ff-rel-1', targetInstanceId: 'ff-inst-factory-1' }], createdAt: '2025-06-01', updatedAt: '2026-05-10' },
  { id: 'ff-inst-wh-3', ontologyId: 'food-factory', classId: 'ff-warehouse', name: '冷库C', description: '黄油、奶油等冷藏原料，恒温 4°C，24 小时温控监控',  properties: { currentLoad: 60.2 }, relations: [{ relationId: 'ff-rel-1', targetInstanceId: 'ff-inst-factory-2' }], createdAt: '2025-09-01', updatedAt: '2026-05-01' },

  // === 生产流水线 ===
  { id: 'ff-inst-pl-1', ontologyId: 'food-factory', classId: 'ff-prodline', name: '饼干生产线', description: '苏打饼干专用产线，产能 2000 袋/小时，含和面→压片→成型→烘烤→包装五工段',  properties: { isActive: true }, relations: [{ relationId: 'ff-rel-2', targetInstanceId: 'ff-inst-factory-1' }], createdAt: '2025-06-01', updatedAt: '2026-05-10' },
  { id: 'ff-inst-pl-2', ontologyId: 'food-factory', classId: 'ff-prodline', name: '面包生产线', description: '牛奶面包产线，产能 1500 个/小时，含和面→发酵→成型→烘烤→冷却→包装六工段',  properties: { isActive: true }, relations: [{ relationId: 'ff-rel-2', targetInstanceId: 'ff-inst-factory-1' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-pl-3', ontologyId: 'food-factory', classId: 'ff-prodline', name: '蛋糕生产线', description: '抹茶蛋糕产线，产能 800 个/小时，含打发→拌粉→注模→烘烤→冷却→包装六工段',  properties: { isActive: true }, relations: [{ relationId: 'ff-rel-2', targetInstanceId: 'ff-inst-factory-2' }], createdAt: '2025-09-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-pl-4', ontologyId: 'food-factory', classId: 'ff-prodline', name: '膨化食品生产线', description: '虾片产线，产能 1200 袋/小时，含拌料→挤压→膨化→烘干→调味→包装六工段',  properties: { isActive: false }, relations: [{ relationId: 'ff-rel-2', targetInstanceId: 'ff-inst-factory-2' }], createdAt: '2025-09-01', updatedAt: '2026-06-01' },

  // === 工人 ===
  { id: 'ff-inst-worker-1', ontologyId: 'food-factory', classId: 'ff-worker', name: '张三', description: '饼干线和面工段操作工，从业 5 年',  properties: { contactPerson: '张三', contactPhone: '13800001111' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-worker-2', ontologyId: 'food-factory', classId: 'ff-worker', name: '李四', description: '饼干线烘烤工段操作工，从业 3 年',  properties: { contactPerson: '李四', contactPhone: '13800002222' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-worker-3', ontologyId: 'food-factory', classId: 'ff-worker', name: '王五', description: '面包线发酵工段操作工，从业 8 年',  properties: { contactPerson: '王五', contactPhone: '13800003333' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-worker-4', ontologyId: 'food-factory', classId: 'ff-worker', name: '赵六', description: '蛋糕线包装工段操作工，从业 2 年',  properties: { contactPerson: '赵六', contactPhone: '13800004444' }, relations: [], createdAt: '2025-09-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-worker-5', ontologyId: 'food-factory', classId: 'ff-worker', name: '钱七', description: '膨化食品线工段长，负责产线日常调度与质量巡检',  properties: { contactPerson: '钱七', contactPhone: '13800005555' }, relations: [], createdAt: '2025-09-01', updatedAt: '2026-05-01' },

  // === 班组 ===
  { id: 'ff-inst-team-1', ontologyId: 'food-factory', classId: 'ff-workteam', name: '甲班', description: '白班生产班组，负责饼干线和面包线 8:00-16:00',  properties: {}, relations: [{ relationId: 'ff-rel-3', targetInstanceId: 'ff-inst-pl-1' }, { relationId: 'ff-rel-4', targetInstanceId: 'ff-inst-worker-1' }, { relationId: 'ff-rel-4', targetInstanceId: 'ff-inst-worker-3' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-team-2', ontologyId: 'food-factory', classId: 'ff-workteam', name: '乙班', description: '夜班生产班组，负责饼干线和面包线 16:00-24:00',  properties: {}, relations: [{ relationId: 'ff-rel-3', targetInstanceId: 'ff-inst-pl-1' }, { relationId: 'ff-rel-4', targetInstanceId: 'ff-inst-worker-2' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-team-3', ontologyId: 'food-factory', classId: 'ff-workteam', name: '丙班', description: '白班生产班组，负责蛋糕线和膨化食品线 8:00-16:00',  properties: {}, relations: [{ relationId: 'ff-rel-3', targetInstanceId: 'ff-inst-pl-3' }, { relationId: 'ff-rel-4', targetInstanceId: 'ff-inst-worker-4' }, { relationId: 'ff-rel-4', targetInstanceId: 'ff-inst-worker-5' }], createdAt: '2025-09-01', updatedAt: '2026-05-01' },

  // === 排班计划 ===
  { id: 'ff-inst-sched-1', ontologyId: 'food-factory', classId: 'ff-shiftschedule', name: '甲班-2026W26', description: '2026年第26周排班，甲班周一至周五白班',  properties: {}, relations: [{ relationId: 'ff-rel-5', targetInstanceId: 'ff-inst-team-1' }], createdAt: '2026-06-20', updatedAt: '2026-06-20' },
  { id: 'ff-inst-sched-2', ontologyId: 'food-factory', classId: 'ff-shiftschedule', name: '乙班-2026W26', description: '2026年第26周排班，乙班周一至周五夜班',  properties: {}, relations: [{ relationId: 'ff-rel-5', targetInstanceId: 'ff-inst-team-2' }], createdAt: '2026-06-20', updatedAt: '2026-06-20' },

  // === 食品产品 ===
  { id: 'ff-inst-prod-1', ontologyId: 'food-factory', classId: 'ff-foodproduct', name: '苏打饼干', description: '经典咸味苏打饼干，净含量 200g/袋，保质期 12 个月',  properties: {}, relations: [], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-prod-2', ontologyId: 'food-factory', classId: 'ff-foodproduct', name: '牛奶面包', description: '软式牛奶面包，净含量 150g/个，保质期 7 天',  properties: {}, relations: [], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-prod-3', ontologyId: 'food-factory', classId: 'ff-foodproduct', name: '抹茶蛋糕', description: '日式抹茶蛋糕，净含量 100g/个，保质期 5 天',  properties: {}, relations: [], createdAt: '2025-09-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-prod-4', ontologyId: 'food-factory', classId: 'ff-foodproduct', name: '虾片', description: '鲜虾膨化虾片，净含量 80g/袋，保质期 9 个月',  properties: {}, relations: [], createdAt: '2025-09-01', updatedAt: '2026-05-01' },

  // === 配方 ===
  { id: 'ff-inst-recipe-1', ontologyId: 'food-factory', classId: 'ff-recipe', name: '苏打饼干配方', description: '标准苏打饼干配方，含 8 种原料，烘烤温度 180°C，时间 12 分钟',  properties: {}, relations: [{ relationId: 'ff-rel-7', targetInstanceId: 'ff-inst-prod-1' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-recipe-2', ontologyId: 'food-factory', classId: 'ff-recipe', name: '牛奶面包配方', description: '牛奶面包配方，含 6 种原料，发酵 60 分钟，烘烤温度 170°C，时间 25 分钟',  properties: {}, relations: [{ relationId: 'ff-rel-7', targetInstanceId: 'ff-inst-prod-2' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-recipe-3', ontologyId: 'food-factory', classId: 'ff-recipe', name: '抹茶蛋糕配方', description: '抹茶蛋糕配方，含 7 种原料，烘烤温度 160°C，时间 35 分钟',  properties: {}, relations: [{ relationId: 'ff-rel-7', targetInstanceId: 'ff-inst-prod-3' }], createdAt: '2025-09-01', updatedAt: '2026-05-01' },

  // === 配方明细 ===
  { id: 'ff-inst-ri-1', ontologyId: 'food-factory', classId: 'ff-recipeitem', name: '面粉-苏打饼干', description: '中筋面粉，用量 500g/批',  properties: { expiryDate: '2026-12-31' }, relations: [{ relationId: 'ff-rel-8', targetInstanceId: 'ff-inst-recipe-1' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-ri-2', ontologyId: 'food-factory', classId: 'ff-recipeitem', name: '酵母-苏打饼干', description: '高活性干酵母，用量 5g/批',  properties: { expiryDate: '2026-08-15' }, relations: [{ relationId: 'ff-rel-8', targetInstanceId: 'ff-inst-recipe-1' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-ri-3', ontologyId: 'food-factory', classId: 'ff-recipeitem', name: '面粉-牛奶面包', description: '高筋面粉，用量 600g/批',  properties: { expiryDate: '2026-12-31' }, relations: [{ relationId: 'ff-rel-8', targetInstanceId: 'ff-inst-recipe-2' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-ri-4', ontologyId: 'food-factory', classId: 'ff-recipeitem', name: '黄油-牛奶面包', description: '无盐黄油，用量 80g/批',  properties: { expiryDate: '2026-07-20' }, relations: [{ relationId: 'ff-rel-8', targetInstanceId: 'ff-inst-recipe-2' }], createdAt: '2025-06-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-ri-5', ontologyId: 'food-factory', classId: 'ff-recipeitem', name: '面粉-抹茶蛋糕', description: '低筋面粉，用量 300g/批',  properties: { expiryDate: '2026-12-31' }, relations: [{ relationId: 'ff-rel-8', targetInstanceId: 'ff-inst-recipe-3' }], createdAt: '2025-09-01', updatedAt: '2026-05-01' },
  { id: 'ff-inst-ri-6', ontologyId: 'food-factory', classId: 'ff-recipeitem', name: '抹茶粉-抹茶蛋糕', description: '日本宇治抹茶粉，用量 15g/批',  properties: { expiryDate: '2026-09-30' }, relations: [{ relationId: 'ff-rel-8', targetInstanceId: 'ff-inst-recipe-3' }], createdAt: '2025-09-01', updatedAt: '2026-05-01' },

  // === 生产工单 ===
  { id: 'ff-inst-po-1', ontologyId: 'food-factory', classId: 'ff-prodorder', name: 'PO-2026-001', description: '2026年春节备货工单，苏打饼干 5000 袋',  properties: { deadline: '2026-01-15', batchNumber: 2026001 }, relations: [{ relationId: 'ff-rel-6', targetInstanceId: 'ff-inst-pl-1' }], createdAt: '2026-01-01', updatedAt: '2026-01-15' },
  { id: 'ff-inst-po-2', ontologyId: 'food-factory', classId: 'ff-prodorder', name: 'PO-2026-002', description: '2026年端午节备货工单，牛奶面包 3000 个',  properties: { deadline: '2026-06-10', batchNumber: 2026002 }, relations: [{ relationId: 'ff-rel-6', targetInstanceId: 'ff-inst-pl-2' }], createdAt: '2026-06-01', updatedAt: '2026-06-10' },
  { id: 'ff-inst-po-3', ontologyId: 'food-factory', classId: 'ff-prodorder', name: 'PO-2026-003', description: '2026年中秋节备货工单，抹茶蛋糕 2000 个',  properties: { deadline: '2026-09-15', batchNumber: 2026003 }, relations: [{ relationId: 'ff-rel-6', targetInstanceId: 'ff-inst-pl-3' }], createdAt: '2026-09-01', updatedAt: '2026-09-15' },

  // === 故障记录 ===
  { id: 'ff-inst-fault-1', ontologyId: 'food-factory', classId: 'ff-faultrecord', name: '饼干线烤箱故障-20260615', description: '烘烤工段烤箱温度失控，实际温度 220°C（设定 180°C），导致 200 袋饼干过焦报废',  properties: {}, relations: [{ relationId: 'ff-rel-9', targetInstanceId: 'ff-inst-pl-1' }], createdAt: '2026-06-15', updatedAt: '2026-06-15' },
  { id: 'ff-inst-fault-2', ontologyId: 'food-factory', classId: 'ff-faultrecord', name: '面包线和面机故障-20260618', description: '和面机电机过载停机，维修耗时 4 小时，更换电机轴承后恢复正常',  properties: {}, relations: [{ relationId: 'ff-rel-9', targetInstanceId: 'ff-inst-pl-2' }], createdAt: '2026-06-18', updatedAt: '2026-06-18' },

  // === 质检记录 ===
  { id: 'ff-inst-qc-1', ontologyId: 'food-factory', classId: 'ff-quality', name: '苏打饼干抽检-20260620', description: '批次 2026001 抽检 10 袋，检测项目：水分含量、碱度、感官指标，全部合格',  properties: {}, relations: [{ relationId: 'ff-rel-10', targetInstanceId: 'ff-inst-po-1' }], createdAt: '2026-06-20', updatedAt: '2026-06-20' },
  { id: 'ff-inst-qc-2', ontologyId: 'food-factory', classId: 'ff-quality', name: '牛奶面包抽检-20260621', description: '批次 2026002 抽检 8 个，检测项目：比容、酸度、微生物指标，全部合格',  properties: {}, relations: [{ relationId: 'ff-rel-10', targetInstanceId: 'ff-inst-po-2' }], createdAt: '2026-06-21', updatedAt: '2026-06-21' },
  { id: 'ff-inst-qc-3', ontologyId: 'food-factory', classId: 'ff-quality', name: '虾片抽检-20260622', description: '虾片抽检 5 袋，检测项目：膨化度、含油率、过氧化值，含油率超标 0.5%，判定不合格',  properties: {}, relations: [{ relationId: 'ff-rel-10', targetInstanceId: 'ff-inst-po-3' }], createdAt: '2026-06-22', updatedAt: '2026-06-22' },
]

// === 推理规则模拟数据 ===

const aiCodingInferenceRules: InferenceRule[] = [
  {
    id: 'ir-1', ontologyId: 'ai-coding', name: '高价值需求判定', description: '成本低、周期短、收益高的需求为高价值',
    classId: 'ac-spec',
    variables: [
      { id: 'v-ac-spec', name: 'spec', classId: 'ac-spec' },
    ],
    conditions: [
      { id: 'irc-1', variableId: 'v-ac-spec', propertyId: 'prop-3', operator: 'eq' as const, value: '高' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ire-1', variableId: 'v-ac-spec', type: 'classify' as const, targetClassId: 'ac-feature', value: '高价值' },
    ],
  },
  {
    id: 'ir-2', ontologyId: 'ai-coding', name: '紧急任务标记', description: '优先级为高的任务自动标记为紧急',
    classId: 'ac-task',
    variables: [
      { id: 'v-ac-task', name: 'task', classId: 'ac-task' },
    ],
    conditions: [
      { id: 'irc-2', variableId: 'v-ac-task', propertyId: 'prop-6', operator: 'eq' as const, value: 'high' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ire-2', variableId: 'v-ac-task', type: 'setProperty' as const, propertyId: 'prop-5', value: 'URGENT' },
    ],
  },
  {
    id: 'ir-3', ontologyId: 'ai-coding', name: '严重缺陷分类', description: '严重程度为 critical 的可复现缺陷归类为阻塞性问题',
    classId: 'ac-bug',
    variables: [
      { id: 'v-ac-bug', name: 'bug', classId: 'ac-bug' },
    ],
    conditions: [
      { id: 'irc-3', variableId: 'v-ac-bug', propertyId: 'prop-8', operator: 'eq' as const, value: 'critical' },
      { id: 'irc-4', variableId: 'v-ac-bug', propertyId: 'prop-9', operator: 'eq' as const, value: 'true' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ire-3', variableId: 'v-ac-bug', type: 'classify' as const, targetClassId: 'ac-compliance', value: '阻塞' },
    ],
  },
  {
    id: 'ir-4', ontologyId: 'ai-coding', name: '跨类关联推理', description: '当 Spec 关联的 Project 名称为空时，标记为缺失项目',
    classId: 'ac-spec',
    variables: [
      { id: 'v-ac-spec', name: 'spec', classId: 'ac-spec' },
      { id: 'v-ac-project', name: 'project', classId: 'ac-project' },
    ],
    conditions: [
      { id: 'irc-5', variableId: 'v-ac-project', propertyId: 'prop-1', operator: 'eq' as const, value: '' },
    ],
    relationConditions: [
      { id: 'rrc-1', sourceVariableId: 'v-ac-project', targetVariableId: 'v-ac-spec', relationId: 'rel-1' },
    ],
    conclusions: [
      { id: 'ire-4', variableId: 'v-ac-spec', type: 'setProperty' as const, propertyId: 'prop-4', value: '缺失项目' },
    ],
  },
]

// === AI Coding 本体的 ActionType 数据 ===

const aiCodingActionTypes: ActionType[] = [
  {
    id: 'at-1', ontologyId: 'ai-coding', classId: 'ac-command',
    name: 'analyze', description: '分析命令：对 Spec 进行结构化需求分析，生成 AnalysisReport 与 UserStory',
    
    params: [
      { name: 'specId', type: 'text', required: true, description: '目标 Spec 的 ID' },
      { name: 'depth', type: 'text', required: false, description: '分析深度：quick / full', defaultValue: 'full' },
    ],
    scriptBody: 'execute analyze --spec-id=${specId} --depth=${depth}',
    createdAt: '2025-06-01', updatedAt: '2026-04-01',
  },
  {
    id: 'at-2', ontologyId: 'ai-coding', classId: 'ac-command',
    name: 'plan', description: '计划命令：根据 Spec 与 AnalysisReport 生成执行计划，分解 Task 并定义 Contract',
    
    params: [
      { name: 'specId', type: 'text', required: true, description: '目标 Spec 的 ID' },
      { name: 'strategy', type: 'text', required: false, description: '计划策略：agile / waterfall', defaultValue: 'agile' },
    ],
    scriptBody: 'execute plan --spec-id=${specId} --strategy=${strategy}',
    createdAt: '2025-06-01', updatedAt: '2026-04-01',
  },
  {
    id: 'at-3', ontologyId: 'ai-coding', classId: 'ac-command',
    name: 'implement', description: '实现命令：根据 Task 与 Contract 执行代码实现，生成源码与测试',
    
    params: [
      { name: 'taskId', type: 'text', required: true, description: '目标 Task 的 ID' },
      { name: 'autoTest', type: 'boolean', required: false, description: '是否自动生成测试用例', defaultValue: true },
    ],
    scriptBody: 'execute implement --task-id=${taskId} --auto-test=${autoTest}',
    createdAt: '2025-06-01', updatedAt: '2026-04-01',
  },
  {
    id: 'at-4', ontologyId: 'ai-coding', classId: 'ac-command',
    name: 'deploy', description: '部署命令：触发 Jenkins 构建并部署指定服务到目标环境',
    
    params: [
      { name: 'serviceId', type: 'text', required: true, description: '目标服务 ID' },
      { name: 'environment', type: 'text', required: true, description: '目标环境：dev / staging / prod' },
      { name: 'version', type: 'text', required: false, description: '部署版本号', defaultValue: 'latest' },
    ],
    scriptBody: 'execute deploy --service-id=${serviceId} --environment=${environment} --version=${version}',
    createdAt: '2025-07-01', updatedAt: '2026-04-15',
  },
  {
    id: 'at-5', ontologyId: 'ai-coding', classId: 'ac-command',
    name: 'archive', description: '归档命令：检查代码与制品一致性，将代码源移交归档',
    
    params: [
      { name: 'projectId', type: 'text', required: true, description: '目标 Project 的 ID' },
      { name: 'includeArtifacts', type: 'boolean', required: false, description: '是否包含制品归档', defaultValue: true },
    ],
    scriptBody: 'execute archive --project-id=${projectId} --include-artifacts=${includeArtifacts}',
    createdAt: '2025-08-01', updatedAt: '2026-03-01',
  },
]

// === 导出：按本体 ID 获取数据 ===

function enrichClass(c: Omit<OntologyClass, 'isDeprecated' | 'disjointClassIds' | 'equivalentClassIds' | 'disjointUnionOf' | 'hasKey' | 'createdAt' | 'updatedAt'> & Partial<OntologyClass>): OntologyClass {
  return {
    isDeprecated: false,
    disjointClassIds: [],
    equivalentClassIds: [],
    disjointUnionOf: [],
    hasKey: [],
    createdAt: '2025-01-15',
    updatedAt: '2026-04-20',
    ...c,
  } as OntologyClass
}

export function getMockClasses(ontologyId: string): OntologyClass[] {
  const map: Record<string, OntologyClass[]> = {
    'ai-coding': aiCodingClasses.map(enrichClass),
    'food-factory': foodFactoryClasses.map(enrichClass),
    'natural-gas': getNaturalGasClasses(),
    'dolphin': getDolphinClasses(),
    'finance': getFinanceClasses(),
  }
  return map[ontologyId] ?? []
}

export function getMockRelations(ontologyId: string): Relation[] {
  const map: Record<string, Relation[]> = {
    'ai-coding': aiCodingRelations,
    'food-factory': foodFactoryRelations,
    'natural-gas': getNaturalGasRelations(),
    'dolphin': getDolphinRelations(),
    'finance': getFinanceRelations(),
  }
  return (map[ontologyId] ?? []).map((r) => ({
    inverseRelationId: undefined,
    domainClassIds: [],
    rangeClassIds: [],
    endpoints: r.endpoints || [{ sourceClassId: (r as any).sourceClassId, targetClassId: (r as any).targetClassId }],
    ...r,
  }))
}

export function getMockProperties(ontologyId: string): Property[] {
  const map: Record<string, Property[]> = {
    'ai-coding': aiCodingProperties,
    'food-factory': foodFactoryProperties,
    'natural-gas': getNaturalGasProperties(),
    'dolphin': getDolphinProperties(),
    'finance': getFinanceProperties(),
  }
  return (map[ontologyId] ?? []).map((p: any) => ({
    ...p,
    bindings: p.bindings || (p.classId ? [{ classId: p.classId, required: p.required || false }] : []),
  }))
}

export function getMockInstances(ontologyId: string): Instance[] {
  const map: Record<string, Instance[]> = {
    'ai-coding': aiCodingInstances,
    'food-factory': foodFactoryInstances,
    'natural-gas': getNaturalGasInstances(),
    'dolphin': getDolphinInstances(),
    'finance': getFinanceInstances(),
  }
  return map[ontologyId] ?? []
}

export function getMockInferenceRules(ontologyId: string): InferenceRule[] {
  const map: Record<string, InferenceRule[]> = {
    'ai-coding': aiCodingInferenceRules,
    'natural-gas': getNaturalGasInferenceRules(),
    'dolphin': getDolphinInferenceRules(),
    'finance': getFinanceInferenceRules(),
  }
  return map[ontologyId] ?? []
}

export function getMockActionTypes(ontologyId: string): ActionType[] {
  const map: Record<string, ActionType[]> = {
    'ai-coding': aiCodingActionTypes,
    'natural-gas': getNaturalGasActionTypes(),
    'dolphin': getDolphinActionTypes(),
    'finance': getFinanceActionTypes(),
  }
  return map[ontologyId] ?? []
}

// === 图数据：预计算节点位置和边 Handle ===

const NODE_WIDTH = 160
const NODE_HEIGHT = 44

function computeGraphState(classes: OntologyClass[], relations: Relation[]): GraphState {
  // 层级布局（dagre）
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', ranksep: 80, nodesep: 60 })
  g.setDefaultEdgeLabel(() => ({}))

  classes.forEach((c) => g.setNode(c.id, { width: NODE_WIDTH, height: NODE_HEIGHT }))
  relations.forEach((r) => g.setEdge(r.endpoints[0].sourceClassId, r.endpoints[0].targetClassId))

  dagre.layout(g)

  const layered: Record<string, { x: number; y: number }> = {}
  classes.forEach((c) => {
    const node = g.node(c.id)
    if (node) {
      layered[c.id] = {
        x: node.x - NODE_WIDTH / 2,
        y: node.y - NODE_HEIGHT / 2,
      }
    }
  })

  // 力导向布局（d3-force）
  const simNodes = classes.map((c) => ({
    id: c.id,
    x: 400 + (Math.random() - 0.5) * 100,
    y: 300 + (Math.random() - 0.5) * 100,
  }))
  const simLinks = relations.map((r) => ({ source: r.endpoints[0].sourceClassId, target: r.endpoints[0].targetClassId }))
  forceSimulation(simNodes)
    .force('link', forceLink(simLinks).id((d: any) => d.id).distance(120))
    .force('charge', forceManyBody().strength(-400))
    .force('center', forceCenter(400, 300))
    .force('collide', forceCollide(NODE_WIDTH / 2 + 15))
    .stop()
    .tick(300)

  const force: Record<string, { x: number; y: number }> = {}
  simNodes.forEach((n) => {
    force[n.id] = { x: n.x, y: n.y }
  })

  const edgeHandles: Record<string, { sourceHandle: string; targetHandle: string }> = {}
  relations.forEach((r) => {
    r.endpoints.forEach((_, idx) => {
      const edgeId = r.endpoints.length > 1 ? `${r.id}-${idx}` : r.id
      edgeHandles[edgeId] = { sourceHandle: 'bottom-50', targetHandle: 'top-50' }
    })
  })
  // 子类边
  classes
    .filter((c) => c.parentClassId)
    .forEach((c) => {
      edgeHandles[`subclass-${c.id}`] = { sourceHandle: 'bottom-50', targetHandle: 'top-50' }
    })

  return { layered, force, edgeHandles, labelOffsets: {} }
}

const graphStateCache: Record<string, GraphState> = {}

export function getMockGraphState(ontologyId: string): GraphState {
  if (graphStateCache[ontologyId]) return graphStateCache[ontologyId]
  const classes = getMockClasses(ontologyId)
  const relations = getMockRelations(ontologyId)
  const state = computeGraphState(classes, relations)
  graphStateCache[ontologyId] = state
  return state
}