import type { Ontology, OntologyClass, Relation, Property, Instance, ActionType, InferenceRule, GraphState } from '@/types'
import dagre from 'dagre'
import { forceSimulation, forceLink, forceManyBody, forceCenter, forceCollide } from 'd3-force'

// ============================================================
// 财务核算本体 (Finance Accounting Ontology)
// ============================================================

const ONTOLOGY_ID = 'finance'

// === 本体定义 ===

export const financeOntology: Ontology = {
  id: ONTOLOGY_ID,
  name: '财务核算',
  description: '覆盖企业财务核算全领域的企业级知识本体，包括组织架构（公司/利润中心/成本中心）、项目管理（WBS）、业务伙伴（客户/供应商/交易伙伴）、会计核算维度（科目/成本要素/功能范围）、指标体系（收入/损益/成本费用/资产负债）及多数据源映射，支撑 SAP 财务模块的指标取数、汇率换算和报表合并',
  version: '1.0.0',
  status: 'published',
  icon: 'Landmark',
  color: '#dc2626',
  guide: '本本体覆盖企业财务核算的完整业务模型，包括组织架构、项目管理、业务伙伴、会计核算维度和指标体系。操作时需遵循指标类别与度量方式的对应关系，以及汇率类型与指标类别的匹配规则。',
  categories: [
    { name: 'org-structure', label: '组织架构', color: '#3b82f6' },
    { name: 'project', label: '项目管理', color: '#f97316' },
    { name: 'partner', label: '业务伙伴', color: '#22c55e' },
    { name: 'accounting', label: '会计核算', color: '#eab308' },
    { name: 'indicator', label: '指标体系', color: '#a855f7' },
    { name: 'measure', label: '度量方式', color: '#ef4444' },
    { name: 'datasource', label: '数据来源', color: '#06b6d4' },
    { name: 'exchange-rate', label: '汇率管理', color: '#ec4899' },
    { name: 'reference', label: '基础参考', color: '#6366f1' },
  ],
  createdAt: '2026-07-06',
  updatedAt: '2026-07-06',
}

// ============================================================
// Class 数据 (42 个类)
// ============================================================

const financeClassesRaw: Omit<OntologyClass, 'isDeprecated' | 'disjointClassIds' | 'equivalentClassIds' | 'disjointUnionOf' | 'hasKey' | 'createdAt' | 'updatedAt'>[] = [
  // ── 组织架构 ──
  {
    id: 'fin-Company', ontologyId: ONTOLOGY_ID,
    name: 'Company', label: '公司',
    description: '企业集团下的法人实体，每个公司下设多个利润中心，是财务核算的基本法人单位',
    icon: 'Building2', iconColor: '#3b82f6', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-ProfitCenter', ontologyId: ONTOLOGY_ID,
    name: 'ProfitCenter', label: '利润中心',
    description: '企业内部的利润核算单元，归属公司管理，用于衡量利润贡献的最小组织单元',
    icon: 'PieChart', iconColor: '#3b82f6', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-CostCenter', ontologyId: ONTOLOGY_ID,
    name: 'CostCenter', label: '成本中心',
    description: '企业内部的成本归集和分配单元，归属利润中心，是成本核算的基本组织单元',
    icon: 'Coins', iconColor: '#3b82f6', properties: [], parentClassId: undefined,
  },

  // ── 项目管理 ──
  {
    id: 'fin-WBS', ontologyId: ONTOLOGY_ID,
    name: 'WBS', label: 'WBS项目',
    description: '工作分解结构（Work Breakdown Structure），SAP 中的项目标识，关联到项目信息、请求成本中心、受益利润中心、责任人等维度',
    icon: 'GitBranch', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-WBS1Level', ontologyId: ONTOLOGY_ID,
    name: 'WBS1Level', label: '一级WBS',
    description: '一级WBS，由WBS编码取前10位派生而来，代表项目定义层级的编码',
    icon: 'GitMerge', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-WBSResponsible', ontologyId: ONTOLOGY_ID,
    name: 'WBSResponsible', label: '责任WBS',
    description: '责任WBS，由项目分类和层级决定截取长度，从WBS编码中动态截取，是组织维度解析的关键环节',
    icon: 'GitFork', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-ProjectInfo', ontologyId: ONTOLOGY_ID,
    name: 'ProjectInfo', label: '项目信息',
    description: '项目定义信息，描述项目的基本属性（分类、市场、业务归属），是一级WBS的上级管理视图',
    icon: 'FolderKanban', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-ProjectGroup', ontologyId: ONTOLOGY_ID,
    name: 'ProjectGroup', label: '项目分组',
    description: '项目分组，按层级组织，用于项目的分类管理和汇总统计',
    icon: 'FolderTree', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-Activity', ontologyId: ONTOLOGY_ID,
    name: 'Activity', label: '作业活动',
    description: '作业活动表，在成本汇总中当WBS为空时通过objectnumber关联作业活动获取WBS元素',
    icon: 'Activity', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-MaintenanceOrderHead', ontologyId: ONTOLOGY_ID,
    name: 'MaintenanceOrderHead', label: '维护订单头',
    description: '维护订单头表，成本汇总中WBS和成本中心都为空时通过objectnumber关联订单获取成本中心和利润中心',
    icon: 'Wrench', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },

  // ── 业务伙伴 ──
  {
    id: 'fin-Customer', ontologyId: ONTOLOGY_ID,
    name: 'Customer', label: '客户',
    description: '客户实体，每个客户关联一个关联类型，按代码区分集团内和集团外客户',
    icon: 'Users', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-Vendor', ontologyId: ONTOLOGY_ID,
    name: 'Vendor', label: '供应商',
    description: '供应商实体，外部服务或物资提供方',
    icon: 'Truck', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-TradingPartner', ontologyId: ONTOLOGY_ID,
    name: 'TradingPartner', label: '交易伙伴',
    description: '交易伙伴，内部交易的对方公司',
    icon: 'Handshake', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-AffiliatedType', ontologyId: ONTOLOGY_ID,
    name: 'AffiliatedType', label: '关联类型',
    description: '关联类型，标识客户与公司的关系类别，区分集团内和集团外',
    icon: 'Tag', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-ResponsiblePerson', ontologyId: ONTOLOGY_ID,
    name: 'ResponsiblePerson', label: '责任人',
    description: '项目责任人，映射到责任成本中心',
    icon: 'User', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },

  // ── 会计核算 ──
  {
    id: 'fin-Account', ontologyId: ONTOLOGY_ID,
    name: 'Account', label: '科目',
    description: '总账科目，如收入科目、应收科目等，按科目编码体系组织，科目代码有层级含义',
    icon: 'BookOpen', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-CostElement', ontologyId: ONTOLOGY_ID,
    name: 'CostElement', label: '成本要素',
    description: '成本核算要素，按成本要素编码体系组织，如材料费、人工成本等具体成本项目',
    icon: 'Calculator', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-FunctionalArea', ontologyId: ONTOLOGY_ID,
    name: 'FunctionalArea', label: '功能范围',
    description: '功能范围，标识成本的功能归属类别，如制造费用、基本生产成本等',
    icon: 'Layers', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-AssetClass', ontologyId: ONTOLOGY_ID,
    name: 'AssetClass', label: '资产分类',
    description: '资产分类，按固定资产种类组织（房屋建筑、无形资产、长期待摊费用、使用权资产）',
    icon: 'Building', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-Currency', ontologyId: ONTOLOGY_ID,
    name: 'Currency', label: '货币',
    description: '货币类型，用于多币种核算和汇率换算',
    icon: 'DollarSign', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },

  // ── 指标体系 ──
  {
    id: 'fin-IndicatorCategory', ontologyId: ONTOLOGY_ID,
    name: 'IndicatorCategory', label: '指标类别',
    description: '指标类别的抽象超类，按业务性质将度量实体分为收入、损益、成本费用、资产负债等类别',
    icon: 'BarChart4', iconColor: '#a855f7', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-Revenue', ontologyId: ONTOLOGY_ID,
    name: 'Revenue', label: '收入类',
    description: '收入类指标，包括集团内收入、集团外收入、科技成果转化收入等',
    icon: 'TrendingUp', iconColor: '#a855f7', properties: [], parentClassId: 'fin-IndicatorCategory',
  },
  {
    id: 'fin-CustomerRevenue', ontologyId: ONTOLOGY_ID,
    name: 'CustomerRevenue', label: '按客户收入',
    description: '按客户分类的收入指标，区分集团内收入与集团外收入',
    icon: 'Users', iconColor: '#a855f7', properties: [], parentClassId: 'fin-Revenue',
  },
  {
    id: 'fin-TechnologyRevenue', ontologyId: ONTOLOGY_ID,
    name: 'TechnologyRevenue', label: '科技成果转化收入',
    description: '科技成果转化类收入指标，科技收入及其细分',
    icon: 'FlaskConical', iconColor: '#a855f7', properties: [], parentClassId: 'fin-Revenue',
  },
  {
    id: 'fin-ProfitAndLoss', ontologyId: ONTOLOGY_ID,
    name: 'ProfitAndLoss', label: '损益类',
    description: '损益类指标，包括税金及附加、财务费用、投资收益、资产处置损益等各类损益项目',
    icon: 'Receipt', iconColor: '#a855f7', properties: [], parentClassId: 'fin-IndicatorCategory',
  },
  {
    id: 'fin-CostExpense', ontologyId: ONTOLOGY_ID,
    name: 'CostExpense', label: '成本费用类',
    description: '成本费用类指标，包括材料费、人工成本、外包支出、折旧及摊销、管理性费用等',
    icon: 'BadgeDollarSign', iconColor: '#a855f7', properties: [], parentClassId: 'fin-IndicatorCategory',
  },
  {
    id: 'fin-MaterialCost', ontologyId: ONTOLOGY_ID,
    name: 'MaterialCost', label: '材料费',
    description: '材料费类成本指标，包括主要材料、辅助材料、动力费、其他材料费等',
    icon: 'Package', iconColor: '#a855f7', properties: [], parentClassId: 'fin-CostExpense',
  },
  {
    id: 'fin-LaborCost', ontologyId: ONTOLOGY_ID,
    name: 'LaborCost', label: '人工成本',
    description: '人工成本类指标，包括工资、福利费等与人员直接相关的成本',
    icon: 'UserPlus', iconColor: '#a855f7', properties: [], parentClassId: 'fin-CostExpense',
  },
  {
    id: 'fin-OutsourcingCost', ontologyId: ONTOLOGY_ID,
    name: 'OutsourcingCost', label: '外包支出',
    description: '外包支出类成本指标，包括外协费、技术服务费、劳务外包、工程分包等',
    icon: 'ArrowUpRight', iconColor: '#a855f7', properties: [], parentClassId: 'fin-CostExpense',
  },
  {
    id: 'fin-DepreciationCost', ontologyId: ONTOLOGY_ID,
    name: 'DepreciationCost', label: '折旧及摊销费',
    description: '折旧及摊销费类指标，包括固定资产折旧、软件摊销、使用权资产折旧、长期待摊费用摊销',
    icon: 'Clock', iconColor: '#a855f7', properties: [], parentClassId: 'fin-CostExpense',
  },
  {
    id: 'fin-ManagementCost', ontologyId: ONTOLOGY_ID,
    name: 'ManagementCost', label: '五项管理性费用',
    description: '五项管理性费用指标，包括差旅、办公、会议、招待、出国人员经费',
    icon: 'ClipboardList', iconColor: '#a855f7', properties: [], parentClassId: 'fin-CostExpense',
  },
  {
    id: 'fin-ManufacturingOverhead', ontologyId: ONTOLOGY_ID,
    name: 'ManufacturingOverhead', label: '制造费用分摊',
    description: '制造费用分摊类指标，包括采购中心、事业部公共、部门公共的分摊成本',
    icon: 'Factory', iconColor: '#a855f7', properties: [], parentClassId: 'fin-CostExpense',
  },
  {
    id: 'fin-BalanceSheet', ontologyId: ONTOLOGY_ID,
    name: 'BalanceSheet', label: '资产负债类',
    description: '资产负债类指标，包括应收类、应付类、合同履约类、存货类、长期资产类',
    icon: 'Scale', iconColor: '#a855f7', properties: [], parentClassId: 'fin-IndicatorCategory',
  },
  {
    id: 'fin-ReceivablesGroup', ontologyId: ONTOLOGY_ID,
    name: 'ReceivablesGroup', label: '应收类',
    description: '应收类指标，包括应收账款及其变体（集团外部、逾期、坏账准备）、合同资产及其变体、其他应收及其坏账准备',
    icon: 'ArrowDownToLine', iconColor: '#a855f7', properties: [], parentClassId: 'fin-BalanceSheet',
  },
  {
    id: 'fin-PayablesGroup', ontologyId: ONTOLOGY_ID,
    name: 'PayablesGroup', label: '应付类',
    description: '应付类指标，包括应付账款、暂估应付、预付账款、其他应付款',
    icon: 'ArrowUpFromLine', iconColor: '#a855f7', properties: [], parentClassId: 'fin-BalanceSheet',
  },
  {
    id: 'fin-ContractBalancesGroup', ontologyId: ONTOLOGY_ID,
    name: 'ContractBalancesGroup', label: '合同履约类',
    description: '合同履约类指标，包括合同履约成本余额/发生额、合同负债',
    icon: 'FileCheck', iconColor: '#a855f7', properties: [], parentClassId: 'fin-BalanceSheet',
  },
  {
    id: 'fin-InventoryGroup', ontologyId: ONTOLOGY_ID,
    name: 'InventoryGroup', label: '存货类',
    description: '存货类指标，包括原材料、库存商品、发出商品、低值易耗品',
    icon: 'PackageOpen', iconColor: '#a855f7', properties: [], parentClassId: 'fin-BalanceSheet',
  },
  {
    id: 'fin-LongTermAssetGroup', ontologyId: ONTOLOGY_ID,
    name: 'LongTermAssetGroup', label: '长期资产类',
    description: '长期资产类指标，包括固定资产、无形资产、长期待摊费用、使用权资产的三种度量（原值、累计折旧/摊销、净值）',
    icon: 'Building', iconColor: '#a855f7', properties: [], parentClassId: 'fin-BalanceSheet',
  },
  {
    id: 'fin-Asset', ontologyId: ONTOLOGY_ID,
    name: 'Asset', label: '资产类',
    description: '资产类指标（当前为空，所有原资产指标已归入资产负债类的长期资产类）',
    icon: 'Landmark', iconColor: '#a855f7', properties: [], parentClassId: 'fin-IndicatorCategory',
  },

  // ── 度量方式 ──
  {
    id: 'fin-MeasureType', ontologyId: ONTOLOGY_ID,
    name: 'MeasureType', label: '度量类型',
    description: '度量类型的抽象超类，按度量方式分为余额度量、发生额度量、计算指标',
    icon: 'Ruler', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-BalanceMeasure', ontologyId: ONTOLOGY_ID,
    name: 'BalanceMeasure', label: '余额度量',
    description: '余额度量：某一时点的存量指标，使用期末汇率（PEND），期间筛选为截止至期末',
    icon: 'Gauge', iconColor: '#ef4444', properties: [], parentClassId: 'fin-MeasureType',
  },
  {
    id: 'fin-FlowMeasure', ontologyId: ONTOLOGY_ID,
    name: 'FlowMeasure', label: '发生额度量',
    description: '发生额度量：某一期间的流量指标，使用平均汇率（AVG），期间筛选为期初至期末',
    icon: 'Activity', iconColor: '#ef4444', properties: [], parentClassId: 'fin-MeasureType',
  },
  {
    id: 'fin-CalculatedMeasure', ontologyId: ONTOLOGY_ID,
    name: 'CalculatedMeasure', label: '计算指标',
    description: '计算指标：由其他度量实体通过公式计算得出，如收入合计由各收入项目加总',
    icon: 'Sigma', iconColor: '#ef4444', properties: [], parentClassId: 'fin-MeasureType',
  },

  // ── 数据来源 ──
  {
    id: 'fin-DataSource', ontologyId: ONTOLOGY_ID,
    name: 'DataSource', label: '数据来源',
    description: '数据来源的抽象超类，包括凭证明细、内部成本汇总、外部成本汇总、资产卡片四个数据源',
    icon: 'Database', iconColor: '#06b6d4', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-VoucherDetail', ontologyId: ONTOLOGY_ID,
    name: 'VoucherDetail', label: '凭证明细',
    description: '记账凭证明细数据源，记录每笔业务分录的科目、金额、借贷方向、客户、WBS等明细信息',
    icon: 'FileText', iconColor: '#06b6d4', properties: [], parentClassId: 'fin-DataSource',
  },
  {
    id: 'fin-CostTotalInternal', ontologyId: ONTOLOGY_ID,
    name: 'CostTotalInternal', label: '内部成本汇总',
    description: '内部成本汇总数据源，记录成本中心间费用分摊的内部流转数据，按发送方/接收方方向标识区分流向',
    icon: 'ArrowLeftRight', iconColor: '#06b6d4', properties: [], parentClassId: 'fin-DataSource',
  },
  {
    id: 'fin-CostTotalExternal', ontologyId: ONTOLOGY_ID,
    name: 'CostTotalExternal', label: '外部成本汇总',
    description: '外部成本汇总数据源，记录从外部供应商获取的成本费用，结构与内部汇总类似但无来源对象',
    icon: 'ExternalLink', iconColor: '#06b6d4', properties: [], parentClassId: 'fin-DataSource',
  },
  {
    id: 'fin-AssetCard', ontologyId: ONTOLOGY_ID,
    name: 'AssetCard', label: '资产卡片',
    description: '固定资产台账数据源，按资产分类管理资产的原始价值、累计折旧/摊销和净值信息',
    icon: 'IdCard', iconColor: '#06b6d4', properties: [], parentClassId: 'fin-DataSource',
  },

  // ── 汇率管理 ──
  {
    id: 'fin-ExchangeRateType', ontologyId: ONTOLOGY_ID,
    name: 'ExchangeRateType', label: '汇率类型',
    description: '汇率类型的抽象超类，分为平均汇率（AVG）和期末汇率（PEND）',
    icon: 'ArrowUpDown', iconColor: '#ec4899', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-AVGExchangeRate', ontologyId: ONTOLOGY_ID,
    name: 'AVGExchangeRate', label: '平均汇率',
    description: '平均汇率：用于期间发生额指标（FlowMeasure），按期间内汇率均值换算，适用于收入类、损益类、成本费用类',
    icon: 'TrendingUp', iconColor: '#ec4899', properties: [], parentClassId: 'fin-ExchangeRateType',
  },
  {
    id: 'fin-PENDExchangeRate', ontologyId: ONTOLOGY_ID,
    name: 'PENDExchangeRate', label: '期末汇率',
    description: '期末汇率：用于时点余额指标（BalanceMeasure），按期间末汇率换算，适用于资产负债类',
    icon: 'CalendarCheck', iconColor: '#ec4899', properties: [], parentClassId: 'fin-ExchangeRateType',
  },

  // ── 基础参考 ──
  {
    id: 'fin-MarketClassification', ontologyId: ONTOLOGY_ID,
    name: 'MarketClassification', label: '市场分类',
    description: '项目的市场分类属性，用于项目维度的市场归属分析',
    icon: 'Globe', iconColor: '#6366f1', properties: [], parentClassId: undefined,
  },
  {
    id: 'fin-BusinessClassification', ontologyId: ONTOLOGY_ID,
    name: 'BusinessClassification', label: '业务分类',
    description: '项目的业务分类属性，用于项目维度的业务归属分析',
    icon: 'Briefcase', iconColor: '#6366f1', properties: [], parentClassId: undefined,
  },
]

// ============================================================
// Property 数据 (13 个属性)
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

const financeProperties: Property[] = [
  // ── 通用属性 ──
  mp('fin-prop-1', '编码', '业务唯一标识编码', 'text', [
    { classId: 'fin-Company', required: true },
    { classId: 'fin-ProfitCenter', required: true },
    { classId: 'fin-CostCenter', required: true },
    { classId: 'fin-WBS', required: true },
    { classId: 'fin-WBS1Level', required: true },
    { classId: 'fin-WBSResponsible', required: true },
    { classId: 'fin-ProjectInfo', required: true },
    { classId: 'fin-ProjectGroup', required: true },
    { classId: 'fin-Customer', required: true },
    { classId: 'fin-Vendor', required: true },
    { classId: 'fin-TradingPartner', required: true },
    { classId: 'fin-AffiliatedType', required: true },
    { classId: 'fin-ResponsiblePerson', required: true },
    { classId: 'fin-Account', required: true },
    { classId: 'fin-CostElement', required: true },
    { classId: 'fin-FunctionalArea', required: true },
    { classId: 'fin-AssetClass', required: true },
    { classId: 'fin-Currency', required: true },
    { classId: 'fin-MarketClassification', required: true },
    { classId: 'fin-BusinessClassification', required: true },
    { classId: 'fin-Activity', required: true },
    { classId: 'fin-MaintenanceOrderHead', required: true },
  ]),
  mp('fin-prop-2', '名称', '业务名称', 'text', [
    { classId: 'fin-Company', required: true },
    { classId: 'fin-ProfitCenter', required: true },
    { classId: 'fin-CostCenter', required: true },
    { classId: 'fin-WBS', required: true },
    { classId: 'fin-WBS1Level', required: true },
    { classId: 'fin-WBSResponsible', required: true },
    { classId: 'fin-ProjectInfo', required: true },
    { classId: 'fin-ProjectGroup', required: true },
    { classId: 'fin-Customer', required: true },
    { classId: 'fin-Vendor', required: true },
    { classId: 'fin-TradingPartner', required: true },
    { classId: 'fin-AffiliatedType', required: true },
    { classId: 'fin-ResponsiblePerson', required: true },
    { classId: 'fin-Account', required: true },
    { classId: 'fin-CostElement', required: true },
    { classId: 'fin-FunctionalArea', required: true },
    { classId: 'fin-AssetClass', required: true },
    { classId: 'fin-Currency', required: true },
    { classId: 'fin-MarketClassification', required: true },
    { classId: 'fin-BusinessClassification', required: true },
    { classId: 'fin-MaintenanceOrderHead', required: true },
  ]),
  mp('fin-prop-3', '层级', '编码体系层次', 'integer', [
    { classId: 'fin-WBS', required: false },
    { classId: 'fin-WBS1Level', required: false },
    { classId: 'fin-WBSResponsible', required: false },
    { classId: 'fin-Account', required: false },
    { classId: 'fin-CostElement', required: false },
  ]),

  // ── 指标度量属性 ──
  mp('fin-prop-4', '科目代码', '使用科目代码（多个以逗号分隔，支持通配符%）', 'text', [
    { classId: 'fin-Revenue', required: false },
    { classId: 'fin-ProfitAndLoss', required: false },
    { classId: 'fin-BalanceSheet', required: false },
    { classId: 'fin-Asset', required: false },
  ]),
  mp('fin-prop-5', '成本要素代码', '使用成本要素代码（多个以逗号分隔）', 'text', [
    { classId: 'fin-CostExpense', required: false },
  ]),
  mp('fin-prop-6', '度量字段', '度量字段名（如 firstLocalCurrencyMoney、leftLocalMoney1、objectCurrencyTotal）', 'text', [
    { classId: 'fin-FlowMeasure', required: false },
    { classId: 'fin-BalanceMeasure', required: false },
  ]),
  mp('fin-prop-7', '借贷方向', '借贷方向标识（direction/-direction/1/0），用于金额符号处理', 'text', [
    { classId: 'fin-Revenue', required: false },
    { classId: 'fin-ProfitAndLoss', required: false },
    { classId: 'fin-BalanceSheet', required: false },
    { classId: 'fin-Asset', required: false },
  ]),
  mp('fin-prop-8', '借贷标识', '成本费用的借贷标识（S/H）', 'text', [
    { classId: 'fin-CostExpense', required: false },
  ]),
  mp('fin-prop-9', '取数条件', '额外的过滤条件，如仅集团内客户、仅集团外客户、资产分类条件等', 'text', [
    { classId: 'fin-Revenue', required: false },
    { classId: 'fin-ProfitAndLoss', required: false },
    { classId: 'fin-CostExpense', required: false },
    { classId: 'fin-BalanceSheet', required: false },
    { classId: 'fin-Asset', required: false },
  ]),
  mp('fin-prop-10', '期间筛选方式', '期间筛选方式：BETWEEN（期初至期末）适用于发生额，LTE（截止至期末）适用于余额', 'text', [
    { classId: 'fin-FlowMeasure', required: false },
    { classId: 'fin-BalanceMeasure', required: false },
  ]),
  mp('fin-prop-11', '组织关联路径', '组织维度的关联路径，如 directProfitCenter、WBS-CostCenter-ProfitCenter', 'text', [
    { classId: 'fin-FlowMeasure', required: false },
    { classId: 'fin-BalanceMeasure', required: false },
  ]),
  mp('fin-prop-12', '计算公式', '计算指标的公式，引用其他指标ID进行加减乘除运算', 'text', [
    { classId: 'fin-CalculatedMeasure', required: false },
  ]),
  mp('fin-prop-13', '汇率例外说明', '汇率使用的例外说明，如参与利润计算时使用AVG而非PEND', 'text', [
    { classId: 'fin-FlowMeasure', required: false },
    { classId: 'fin-BalanceMeasure', required: false },
  ]),
]

// ============================================================
// Relation 数据 (26 条关系)
// ============================================================

const financeRelations: Relation[] = [
  // ── 组织架构关系 ──
  { id: 'fin-rel-1', ontologyId: ONTOLOGY_ID, name: 'hasProfitCenter', description: '公司下设利润中心', endpoints: [{ sourceClassId: 'fin-Company', targetClassId: 'fin-ProfitCenter' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-2', ontologyId: ONTOLOGY_ID, name: 'belongsToCompany', description: '度量指标归属公司', endpoints: [{ sourceClassId: 'fin-MeasureType', targetClassId: 'fin-Company' }], properties: ['Functional'], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-3', ontologyId: ONTOLOGY_ID, name: 'hasCostCenter', description: '利润中心下设成本中心', endpoints: [{ sourceClassId: 'fin-ProfitCenter', targetClassId: 'fin-CostCenter' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-4', ontologyId: ONTOLOGY_ID, name: 'belongsToProfitCenter', description: '成本中心归属利润中心', endpoints: [{ sourceClassId: 'fin-CostCenter', targetClassId: 'fin-ProfitCenter' }], properties: ['Functional'], domainClassIds: [], rangeClassIds: [] },

  // ── 项目关系 ──
  { id: 'fin-rel-5', ontologyId: ONTOLOGY_ID, name: 'hasProjectInfo', description: 'WBS关联项目信息', endpoints: [{ sourceClassId: 'fin-WBS', targetClassId: 'fin-ProjectInfo' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-6', ontologyId: ONTOLOGY_ID, name: 'hasRequestingCostCenter', description: 'WBS的请求成本中心', endpoints: [{ sourceClassId: 'fin-WBS', targetClassId: 'fin-CostCenter' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-7', ontologyId: ONTOLOGY_ID, name: 'hasWBSProfitCenter', description: 'WBS的受益利润中心', endpoints: [{ sourceClassId: 'fin-WBS', targetClassId: 'fin-ProfitCenter' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-8', ontologyId: ONTOLOGY_ID, name: 'hasFunctionalArea', description: 'WBS关联功能范围', endpoints: [{ sourceClassId: 'fin-WBS', targetClassId: 'fin-FunctionalArea' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-9', ontologyId: ONTOLOGY_ID, name: 'hasResponsiblePerson', description: 'WBS的责任人', endpoints: [{ sourceClassId: 'fin-WBS', targetClassId: 'fin-ResponsiblePerson' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-10', ontologyId: ONTOLOGY_ID, name: 'derivedFromWBS', description: '一级WBS派生自WBS', endpoints: [{ sourceClassId: 'fin-WBS1Level', targetClassId: 'fin-WBS' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-11', ontologyId: ONTOLOGY_ID, name: 'hasProjectGroup', description: 'WBS归属项目分组', endpoints: [{ sourceClassId: 'fin-WBS', targetClassId: 'fin-ProjectGroup' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-12', ontologyId: ONTOLOGY_ID, name: 'hasMarketClassification', description: '项目市场分类', endpoints: [{ sourceClassId: 'fin-ProjectInfo', targetClassId: 'fin-MarketClassification' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-13', ontologyId: ONTOLOGY_ID, name: 'hasBusinessClassification', description: '项目业务分类', endpoints: [{ sourceClassId: 'fin-ProjectInfo', targetClassId: 'fin-BusinessClassification' }], properties: [], domainClassIds: [], rangeClassIds: [] },

  // ── 业务伙伴关系 ──
  { id: 'fin-rel-14', ontologyId: ONTOLOGY_ID, name: 'hasAffiliatedType', description: '客户关联类型', endpoints: [{ sourceClassId: 'fin-Customer', targetClassId: 'fin-AffiliatedType' }], properties: ['Functional'], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-15', ontologyId: ONTOLOGY_ID, name: 'mapsToCostCenter', description: '责任人映射成本中心', endpoints: [{ sourceClassId: 'fin-ResponsiblePerson', targetClassId: 'fin-CostCenter' }], properties: [], domainClassIds: [], rangeClassIds: [] },

  // ── 指标体系关系 ──
  { id: 'fin-rel-16', ontologyId: ONTOLOGY_ID, name: 'belongsToCategory', description: '指标归属类别', endpoints: [{ sourceClassId: 'fin-MeasureType', targetClassId: 'fin-IndicatorCategory' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-17', ontologyId: ONTOLOGY_ID, name: 'hasDataSource', description: '指标数据来源于', endpoints: [{ sourceClassId: 'fin-MeasureType', targetClassId: 'fin-DataSource' }], properties: ['Functional'], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-18', ontologyId: ONTOLOGY_ID, name: 'hasExchangeRateType', description: '指标使用汇率类型', endpoints: [{ sourceClassId: 'fin-MeasureType', targetClassId: 'fin-ExchangeRateType' }], properties: ['Functional'], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-19', ontologyId: ONTOLOGY_ID, name: 'hasSubIndicator', description: '计算指标由子指标组成', endpoints: [{ sourceClassId: 'fin-CalculatedMeasure', targetClassId: 'fin-MeasureType' }], properties: [], domainClassIds: [], rangeClassIds: [] },

  // ── 数据源关系 ──
  { id: 'fin-rel-20', ontologyId: ONTOLOGY_ID, name: 'hasAssetClass', description: '资产关联资产分类', endpoints: [{ sourceClassId: 'fin-AssetCard', targetClassId: 'fin-AssetClass' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-21', ontologyId: ONTOLOGY_ID, name: 'usesAccount', description: '凭证明细使用科目', endpoints: [{ sourceClassId: 'fin-VoucherDetail', targetClassId: 'fin-Account' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-22', ontologyId: ONTOLOGY_ID, name: 'usesCostElement', description: '凭证明细使用成本要素', endpoints: [{ sourceClassId: 'fin-VoucherDetail', targetClassId: 'fin-CostElement' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-23', ontologyId: ONTOLOGY_ID, name: 'hasWBS', description: '凭证明细关联WBS', endpoints: [{ sourceClassId: 'fin-VoucherDetail', targetClassId: 'fin-WBS' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-24', ontologyId: ONTOLOGY_ID, name: 'hasCustomer', description: '凭证明细关联客户', endpoints: [{ sourceClassId: 'fin-VoucherDetail', targetClassId: 'fin-Customer' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-25', ontologyId: ONTOLOGY_ID, name: 'hasTradingPartner', description: '凭证明细关联交易伙伴', endpoints: [{ sourceClassId: 'fin-VoucherDetail', targetClassId: 'fin-TradingPartner' }], properties: [], domainClassIds: [], rangeClassIds: [] },
  { id: 'fin-rel-26', ontologyId: ONTOLOGY_ID, name: 'hasVendor', description: '凭证明细关联供应商', endpoints: [{ sourceClassId: 'fin-VoucherDetail', targetClassId: 'fin-Vendor' }], properties: [], domainClassIds: [], rangeClassIds: [] },
]

// ============================================================
// Instance 数据 (代表性实例)
// ============================================================

const financeInstances: Instance[] = [
  // ═══ 组织架构 ═══
  { id: 'fin-inst-company-5002', ontologyId: ONTOLOGY_ID, classId: 'fin-Company', name: 'company_5002', description: '法人公司 5002，集团核心公司', properties: { '编码': '5002', '名称': '核心公司' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-profitcenter-main', ontologyId: ONTOLOGY_ID, classId: 'fin-ProfitCenter', name: 'profitcenter_main', description: '主营利润中心，归属公司5002', properties: { '编码': 'PC001', '名称': '主营利润中心' }, relations: [{ relationId: 'fin-rel-1', targetInstanceId: 'fin-inst-company-5002' }], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-costcenter-prod', ontologyId: ONTOLOGY_ID, classId: 'fin-CostCenter', name: 'costcenter_prod', description: '生产成本中心，归属主营利润中心', properties: { '编码': 'CC001', '名称': '生产成本中心' }, relations: [{ relationId: 'fin-rel-4', targetInstanceId: 'fin-inst-profitcenter-main' }], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 汇率类型 ═══
  { id: 'fin-inst-avg-rate', ontologyId: ONTOLOGY_ID, classId: 'fin-AVGExchangeRate', name: 'avg_exchange_rate', description: '平均汇率（AVG），用于期间发生额指标换算，适用于收入类、损益类、成本费用类', properties: { '编码': 'AVG', '名称': '平均汇率' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-pend-rate', ontologyId: ONTOLOGY_ID, classId: 'fin-PENDExchangeRate', name: 'pend_exchange_rate', description: '期末汇率（PEND），用于时点余额指标换算，适用于资产负债类', properties: { '编码': 'PEND', '名称': '期末汇率' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 数据来源 ═══
  { id: 'fin-inst-voucher-detail', ontologyId: ONTOLOGY_ID, classId: 'fin-VoucherDetail', name: 'voucher_detail', description: '凭证明细数据源，来源表 ods.efi_voucherdtl，记录每笔业务分录的明细信息', properties: { '编码': 'VOUCHER', '名称': '凭证明细' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-cost-internal', ontologyId: ONTOLOGY_ID, classId: 'fin-CostTotalInternal', name: 'cost_internal', description: '内部成本汇总数据源，来源表 ods.eco_costtotalsinternal，记录成本中心间费用分摊', properties: { '编码': 'COST_INT', '名称': '内部成本汇总' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-cost-external', ontologyId: ONTOLOGY_ID, classId: 'fin-CostTotalExternal', name: 'cost_external', description: '外部成本汇总数据源，来源表 ods.eco_costtotalsexternal，记录外部供应商成本费用', properties: { '编码': 'COST_EXT', '名称': '外部成本汇总' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-asset-card', ontologyId: ONTOLOGY_ID, classId: 'fin-AssetCard', name: 'asset_card', description: '资产卡片数据源，来源表 ods.EAM_YearChange 等，按资产分类管理资产价值信息', properties: { '编码': 'ASSET', '名称': '资产卡片' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 收入指标（代表性实例） ═══
  { id: 'fin-inst-revenue-total', ontologyId: ONTOLOGY_ID, classId: 'fin-CalculatedMeasure', name: 'revenue_total', description: '损益-收入-合计：集团内收入 + 集团外收入', properties: { '借贷方向': '0', '取数条件': '占位,值恒为0', '编码': 'Revenue13', '名称': '收入合计' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-voucher-detail' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
    { relationId: 'fin-rel-16', targetInstanceId: 'fin-inst-revenue-total' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-revenue-internal', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure', name: 'revenue_internal', description: '损益-收入-按客户-集团内收入，科目代码 6001001000', properties: { '科目代码': '6001001000', '度量字段': 'firstLocalCurrencyMoney', '借贷方向': '1', '期间筛选方式': 'BETWEEN', '取数条件': '仅集团内客户', '组织关联路径': 'directProfitCenter', '编码': 'Revenue14', '名称': '集团内收入' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-voucher-detail' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
    { relationId: 'fin-rel-16', targetInstanceId: 'fin-inst-revenue-total' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-revenue-external', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure', name: 'revenue_external', description: '损益-收入-按客户-集团外收入，科目代码 6001001000', properties: { '科目代码': '6001001000', '度量字段': 'firstLocalCurrencyMoney', '借贷方向': '1', '期间筛选方式': 'BETWEEN', '取数条件': '仅集团外客户', '组织关联路径': 'directProfitCenter', '编码': 'Revenue15', '名称': '集团外收入' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-voucher-detail' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
    { relationId: 'fin-rel-16', targetInstanceId: 'fin-inst-revenue-total' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 损益指标（代表性实例） ═══
  { id: 'fin-inst-pl-tax', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure', name: 'pl_tax_surcharge', description: '损益-税金及附加，多科目代码', properties: { '科目代码': '6403001002,6403001004,6403001005,6403001007,6403002006', '度量字段': 'firstLocalCurrencyMoney', '借贷方向': 'direction', '期间筛选方式': 'BETWEEN', '组织关联路径': 'directProfitCenter', '编码': 'ProfitAndLoss18', '名称': '税金及附加' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-voucher-detail' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-pl-finance-cost', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure', name: 'pl_finance_cost', description: '损益-财务费用', properties: { '科目代码': '6603006998,6603006019,6603005012,6603005001', '度量字段': 'firstLocalCurrencyMoney', '借贷方向': 'direction', '期间筛选方式': 'BETWEEN', '组织关联路径': 'directProfitCenter', '编码': 'ProfitAndLoss19', '名称': '财务费用' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-voucher-detail' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 成本费用指标（代表性实例） ═══
  { id: 'fin-inst-cost-material', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure', name: 'cost_material_main', description: '成本费用-材料费-主要材料，成本要素 5002000000', properties: { '成本要素代码': '5002000000', '度量字段': 'objectCurrencyTotal', '借贷标识': 'S', '期间筛选方式': 'BETWEEN', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'Cost31', '名称': '主要材料' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-cost-internal' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-cost-labor', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure', name: 'cost_labor', description: '成本费用-人工成本，多成本要素', properties: { '成本要素代码': '5010010100,5010010201,5010010202,5010010203', '度量字段': 'objectCurrencyTotal', '借贷标识': 'S', '期间筛选方式': 'BETWEEN', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'Cost37', '名称': '人工成本' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-cost-internal' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-cost-depreciation', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure', name: 'cost_depreciation_fixed', description: '成本费用-折旧及摊销费-固定资产折旧，成本要素 5011010000', properties: { '成本要素代码': '5011010000', '度量字段': 'objectCurrencyTotal', '借贷标识': 'S', '期间筛选方式': 'BETWEEN', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'Cost45', '名称': '固定资产折旧' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-cost-internal' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-cost-travel', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure', name: 'cost_travel', description: '成本费用-五项管理性费用-差旅费，成本要素 5042000000', properties: { '成本要素代码': '5042000000', '度量字段': 'objectCurrencyTotal', '借贷标识': 'S', '期间筛选方式': 'BETWEEN', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'Cost50', '名称': '差旅费' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-cost-internal' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-avg-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 资产负债指标（代表性实例） ═══
  { id: 'fin-inst-balance-ar', ontologyId: ONTOLOGY_ID, classId: 'fin-BalanceMeasure', name: 'balance_ar', description: '资产负债-应收账款余额，科目 1122001000,1122999000', properties: { '科目代码': '1122001000,1122999000', '度量字段': 'leftLocalMoney1', '借贷方向': 'direction', '期间筛选方式': 'LTE', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'Balance114', '名称': '应收账款余额' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-voucher-detail' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-pend-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-balance-ap', ontologyId: ONTOLOGY_ID, classId: 'fin-BalanceMeasure', name: 'balance_ap', description: '资产负债-应付账款余额，科目 2202001000,2202999000', properties: { '科目代码': '2202001000,2202999000', '度量字段': 'leftLocalMoney1', '借贷方向': '-direction', '期间筛选方式': 'LTE', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'Balance117', '名称': '应付账款余额' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-voucher-detail' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-pend-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-balance-inventory', ontologyId: ONTOLOGY_ID, classId: 'fin-BalanceMeasure', name: 'balance_raw_material', description: '资产负债-原材料，科目 1403000000', properties: { '科目代码': '1403000000', '度量字段': 'firstLocalCurrencyMoney', '借贷方向': 'direction', '期间筛选方式': 'LTE', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'Balance127', '名称': '原材料' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-voucher-detail' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-pend-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 长期资产指标（代表性实例） ═══
  { id: 'fin-inst-asset-fixed-org', ontologyId: ONTOLOGY_ID, classId: 'fin-BalanceMeasure', name: 'asset_fixed_org_value', description: '资产负债-固定资产-原值，资产分类=10100', properties: { '期间筛选方式': 'LTE', '取数条件': '资产分类=10100', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'AssetsOrgValue_1010', '名称': '固定资产原值' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-asset-card' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-pend-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-asset-fixed-accu', ontologyId: ONTOLOGY_ID, classId: 'fin-BalanceMeasure', name: 'asset_fixed_accumulated', description: '资产负债-固定资产-累计折旧，资产分类=10100', properties: { '期间筛选方式': 'LTE', '取数条件': '资产分类=10100', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'AccumulateValue_1010', '名称': '固定资产累计折旧' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-asset-card' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-pend-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-asset-fixed-net', ontologyId: ONTOLOGY_ID, classId: 'fin-CalculatedMeasure', name: 'asset_fixed_net_value', description: '资产负债-固定资产-净值 = 原值 - 累计折旧', properties: { '计算公式': 'AssetsOrgValue_1010 - AccumulateValue_1010', '期间筛选方式': 'LTE', '取数条件': '资产分类=10100', '组织关联路径': 'WBS-CostCenter-ProfitCenter', '编码': 'NetValue_1010', '名称': '固定资产净值' }, relations: [
    { relationId: 'fin-rel-17', targetInstanceId: 'fin-inst-asset-card' },
    { relationId: 'fin-rel-18', targetInstanceId: 'fin-inst-pend-rate' },
  ], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 计算指标 — 成本费用小计 ═══
  { id: 'fin-inst-cost-material-subtotal', ontologyId: ONTOLOGY_ID, classId: 'fin-CalculatedMeasure', name: 'cost_material_subtotal', description: '成本费用-材料费-小计 = 主要材料+辅助材料+动力水+动力电+其它材料费', properties: { '计算公式': 'Cost31+Cost32+Cost34+Cost35+Cost36', '编码': 'Cost30', '名称': '材料费小计' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-cost-total', ontologyId: ONTOLOGY_ID, classId: 'fin-CalculatedMeasure', name: 'cost_total', description: '成本费用-合计，汇总所有成本费用项目', properties: { '计算公式': 'Cost31+Cost32+...+Cost124', '编码': 'Cost29', '名称': '成本费用合计' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },

  // ═══ 计算指标 — 利润/利润率 ═══
  { id: 'fin-inst-profit', ontologyId: ONTOLOGY_ID, classId: 'fin-CalculatedMeasure', name: 'project_profit', description: '收入项目利润 = 收入 - 税金 - 财务费用 + 投资收益 + 资产处置 + 其他收益 - 减值损失 - 信用减值 + 营业外收入 - 营业外支出 - 所得税 - 成本费用合计', properties: { '计算公式': 'Revenue14+Revenue15-ProfitAndLoss18-ProfitAndLoss19+ProfitAndLoss20+ProfitAndLoss21+ProfitAndLoss22-ProfitAndLoss23-ProfitAndLoss24+ProfitAndLoss25-ProfitAndLoss26-ProfitAndLoss27-Cost29', '编码': 'Revenue11', '名称': '收入项目利润' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
  { id: 'fin-inst-profit-rate', ontologyId: ONTOLOGY_ID, classId: 'fin-CalculatedMeasure', name: 'project_profit_rate', description: '收入项目利润率 = 利润 / 收入合计', properties: { '计算公式': 'Revenue11 / Revenue13', '编码': 'Revenue12', '名称': '收入项目利润率' }, relations: [], createdAt: '2026-07-06', updatedAt: '2026-07-06' },
]

// ============================================================
// ActionType 数据 (8 个)
// ============================================================

const financeActionTypes: ActionType[] = [
  {
    id: 'fin-at-1', ontologyId: ONTOLOGY_ID, classId: 'fin-FlowMeasure',
    name: '查询发生额指标', description: '根据期间范围、科目代码和利润中心查询发生额指标数据',
    status: 'active',
    params: [
      { name: 'startPeriod', type: 'text', required: true, description: '起始期间（YYYYMM）' },
      { name: 'endPeriod', type: 'text', required: true, description: '截止期间（YYYYMM）' },
      { name: 'accountCodes', type: 'text', required: true, description: '科目代码（逗号分隔）' },
      { name: 'profitCenter', type: 'text', required: false, description: '利润中心编码' },
    ],
    scriptBody: 'execute queryFlowMeasure --start=${startPeriod} --end=${endPeriod} --accounts=${accountCodes} --profitCenter=${profitCenter}',
    createdAt: '2026-07-06', updatedAt: '2026-07-06',
  },
  {
    id: 'fin-at-2', ontologyId: ONTOLOGY_ID, classId: 'fin-BalanceMeasure',
    name: '查询余额指标', description: '根据截止期间、科目代码和利润中心查询时点余额指标',
    status: 'active',
    params: [
      { name: 'period', type: 'text', required: true, description: '截止期间（YYYYMM）' },
      { name: 'accountCodes', type: 'text', required: true, description: '科目代码（逗号分隔）' },
      { name: 'profitCenter', type: 'text', required: false, description: '利润中心编码' },
    ],
    scriptBody: 'execute queryBalanceMeasure --period=${period} --accounts=${accountCodes} --profitCenter=${profitCenter}',
    createdAt: '2026-07-06', updatedAt: '2026-07-06',
  },
  {
    id: 'fin-at-3', ontologyId: ONTOLOGY_ID, classId: 'fin-CalculatedMeasure',
    name: '计算复合指标', description: '根据公式从子指标计算复合指标值，如利润率、费用小计等',
    status: 'active',
    params: [
      { name: 'formula', type: 'text', required: true, description: '计算公式' },
      { name: 'period', type: 'text', required: true, description: '计算期间' },
      { name: 'subIndicatorIds', type: 'text', required: true, description: '子指标ID列表（逗号分隔）' },
    ],
    scriptBody: 'execute calculateMeasure --formula=${formula} --period=${period} --indicators=${subIndicatorIds}',
    createdAt: '2026-07-06', updatedAt: '2026-07-06',
  },
  {
    id: 'fin-at-4', ontologyId: ONTOLOGY_ID, classId: 'fin-VoucherDetail',
    name: '查询凭证明细', description: '根据科目、期间、WBS、客户等维度查询凭证明细数据',
    status: 'active',
    params: [
      { name: 'accountId', type: 'text', required: false, description: '科目编码' },
      { name: 'wbsId', type: 'text', required: false, description: 'WBS编码' },
      { name: 'customerId', type: 'text', required: false, description: '客户编码' },
      { name: 'period', type: 'text', required: true, description: '会计期间' },
    ],
    scriptBody: 'execute queryVoucherDetail --account=${accountId} --wbs=${wbsId} --customer=${customerId} --period=${period}',
    createdAt: '2026-07-06', updatedAt: '2026-07-06',
  },
  {
    id: 'fin-at-5', ontologyId: ONTOLOGY_ID, classId: 'fin-WBS',
    name: '解析WBS组织维度', description: '根据WBS编码解析关联的请求成本中心、受益利润中心和责任人',
    status: 'active',
    params: [
      { name: 'wbsCode', type: 'text', required: true, description: 'WBS编码' },
      { name: 'projectCategory', type: 'text', required: false, description: '项目分类' },
    ],
    scriptBody: 'execute resolveWBSDimensions --code=${wbsCode} --category=${projectCategory}',
    createdAt: '2026-07-06', updatedAt: '2026-07-06',
  },
  {
    id: 'fin-at-6', ontologyId: ONTOLOGY_ID, classId: 'fin-MeasureType',
    name: '汇率换算', description: '对指标值按指定汇率类型进行货币换算',
    status: 'active',
    params: [
      { name: 'measureId', type: 'text', required: true, description: '指标实例ID' },
      { name: 'rateType', type: 'text', required: true, description: '汇率类型：AVG/PEND' },
      { name: 'targetCurrency', type: 'text', required: false, description: '目标货币代码', defaultValue: 'CNY' },
    ],
    scriptBody: 'execute convertCurrency --measure=${measureId} --rateType=${rateType} --currency=${targetCurrency}',
    createdAt: '2026-07-06', updatedAt: '2026-07-06',
  },
  {
    id: 'fin-at-7', ontologyId: ONTOLOGY_ID, classId: 'fin-AssetCard',
    name: '查询资产价值', description: '根据资产分类和期间查询资产的原值、累计折旧/摊销和净值',
    status: 'active',
    params: [
      { name: 'assetClass', type: 'text', required: true, description: '资产分类编码（10100/30100/40100/ROU）' },
      { name: 'period', type: 'text', required: true, description: '会计期间' },
      { name: 'valueType', type: 'text', required: true, description: '价值类型：orgValue/accumulatedValue/netValue' },
    ],
    scriptBody: 'execute queryAssetValue --class=${assetClass} --period=${period} --type=${valueType}',
    createdAt: '2026-07-06', updatedAt: '2026-07-06',
  },
  {
    id: 'fin-at-8', ontologyId: ONTOLOGY_ID, classId: 'fin-MeasureType',
    name: '生成财务报表', description: '根据指定的指标集合和期间生成财务报表（利润表/资产负债表）',
    status: 'active',
    params: [
      { name: 'reportType', type: 'text', required: true, description: '报表类型：profitAndLoss/balanceSheet' },
      { name: 'period', type: 'text', required: true, description: '报表期间' },
      { name: 'companyId', type: 'text', required: true, description: '公司编码' },
    ],
    scriptBody: 'execute generateReport --type=${reportType} --period=${period} --company=${companyId}',
    createdAt: '2026-07-06', updatedAt: '2026-07-06',
  },
]

// ============================================================
// InferenceRule 数据 (6 条)
// ============================================================

const financeInferenceRules: InferenceRule[] = [
  {
    id: 'fin-ir-1', ontologyId: ONTOLOGY_ID, name: '发生额指标必须使用平均汇率', description: 'FlowMeasure 类型的度量指标必须使用 AVGExchangeRate 进行汇率换算',
    classId: 'fin-FlowMeasure',
    variables: [
      { id: 'v-fin-flow', name: 'flowMeasure', classId: 'fin-FlowMeasure' },
    ],
    conditions: [
      { id: 'fin-irc-1', variableId: 'v-fin-flow', propertyId: 'fin-prop-10', operator: 'eq', value: 'BETWEEN' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'fin-ire-1', variableId: 'v-fin-flow', type: 'setProperty', propertyId: 'fin-prop-1', value: '必须使用AVG汇率' },
    ],
  },
  {
    id: 'fin-ir-2', ontologyId: ONTOLOGY_ID, name: '余额指标必须使用期末汇率', description: 'BalanceMeasure 类型的度量指标必须使用 PENDExchangeRate 进行汇率换算',
    classId: 'fin-BalanceMeasure',
    variables: [
      { id: 'v-fin-balance', name: 'balanceMeasure', classId: 'fin-BalanceMeasure' },
    ],
    conditions: [
      { id: 'fin-irc-2', variableId: 'v-fin-balance', propertyId: 'fin-prop-10', operator: 'eq', value: 'LTE' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'fin-ire-2', variableId: 'v-fin-balance', type: 'setProperty', propertyId: 'fin-prop-1', value: '必须使用PEND汇率' },
    ],
  },
  {
    id: 'fin-ir-3', ontologyId: ONTOLOGY_ID, name: '收入类指标归入收入类别', description: 'Revenue 及其子类的指标实例必须归属到 Revenue 指标类别',
    classId: 'fin-Revenue',
    variables: [
      { id: 'v-fin-revenue', name: 'revenue', classId: 'fin-Revenue' },
    ],
    conditions: [
      { id: 'fin-irc-3', variableId: 'v-fin-revenue', propertyId: 'fin-prop-4', operator: 'contains', value: '6001' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'fin-ire-3', variableId: 'v-fin-revenue', type: 'classify', targetClassId: 'fin-IndicatorCategory', value: '收入类' },
    ],
  },
  {
    id: 'fin-ir-4', ontologyId: ONTOLOGY_ID, name: '资产卡片按资产分类过滤', description: 'AssetCard 中的资产指标必须指定资产分类过滤条件',
    classId: 'fin-AssetCard',
    variables: [
      { id: 'v-fin-asset', name: 'assetCard', classId: 'fin-AssetCard' },
    ],
    conditions: [
      { id: 'fin-irc-4', variableId: 'v-fin-asset', propertyId: 'fin-prop-1', operator: 'contains', value: 'ASSET' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'fin-ire-4', variableId: 'v-fin-asset', type: 'setProperty', propertyId: 'fin-prop-9', value: '必须指定资产分类过滤条件' },
    ],
  },
  {
    id: 'fin-ir-5', ontologyId: ONTOLOGY_ID, name: 'WBS组织维度解析链', description: 'WBS→责任WBS→成本中心→利润中心→公司 形成完整的组织维度解析链',
    classId: 'fin-WBS',
    variables: [
      { id: 'v-fin-wbs', name: 'wbs', classId: 'fin-WBS' },
    ],
    conditions: [
      { id: 'fin-irc-5', variableId: 'v-fin-wbs', propertyId: 'fin-prop-1', operator: 'contains', value: 'WBS' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'fin-ire-5', variableId: 'v-fin-wbs', type: 'setProperty', propertyId: 'fin-prop-11', value: 'WBS-CostCenter-ProfitCenter' },
    ],
  },
  {
    id: 'fin-ir-6', ontologyId: ONTOLOGY_ID, name: '计算指标依赖校验', description: 'CalculatedMeasure 必须至少关联一个子指标（hasSubIndicator）',
    classId: 'fin-CalculatedMeasure',
    variables: [
      { id: 'v-fin-calc', name: 'calculatedMeasure', classId: 'fin-CalculatedMeasure' },
    ],
    conditions: [
      { id: 'fin-irc-6', variableId: 'v-fin-calc', propertyId: 'fin-prop-12', operator: 'contains', value: '+' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'fin-ire-6', variableId: 'v-fin-calc', type: 'setProperty', propertyId: 'fin-prop-1', value: '必须关联子指标' },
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
    createdAt: '2026-07-06',
    updatedAt: '2026-07-06',
    ...c,
  } as OntologyClass
}

const enrichedClasses = financeClassesRaw.map(enrichClass)

export function getFinanceOntology(): Ontology {
  return financeOntology
}

export function getFinanceClasses(): OntologyClass[] {
  return enrichedClasses
}

export function getFinanceRelations(): Relation[] {
  return financeRelations.map((r) => ({
    inverseRelationId: undefined,
    domainClassIds: [],
    rangeClassIds: [],
    ...r,
  }))
}

export function getFinanceProperties(): Property[] {
  return financeProperties
}

export function getFinanceInstances(): Instance[] {
  return financeInstances
}

export function getFinanceActionTypes(): ActionType[] {
  return financeActionTypes
}

export function getFinanceInferenceRules(): InferenceRule[] {
  return financeInferenceRules
}

// ============================================================
// 图状态预计算
// ============================================================

const NODE_WIDTH = 160
const NODE_HEIGHT = 44

function computeFinanceGraphState(): GraphState {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', ranksep: 80, nodesep: 60 })
  g.setDefaultEdgeLabel(() => ({}))

  enrichedClasses.forEach((c) => g.setNode(c.id, { width: NODE_WIDTH, height: NODE_HEIGHT }))
  financeRelations.forEach((r) => g.setEdge(r.endpoints[0].sourceClassId, r.endpoints[0].targetClassId))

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
  const simLinks = financeRelations.map((r) => ({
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
  financeRelations.forEach((r) => {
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

export function getFinanceGraphState(): GraphState {
  if (!graphStateCache) {
    graphStateCache = computeFinanceGraphState()
  }
  return graphStateCache
}