import type { Ontology, OntologyClass, Relation, Property, Instance, ActionType, InferenceRule, GraphState } from '@/types'
import dagre from 'dagre'
import { forceSimulation, forceLink, forceManyBody, forceCenter, forceCollide } from 'd3-force'

// ============================================================
// 天然气销售本体 (Natural Gas Sales Ontology)
// ============================================================

const ONTOLOGY_ID = 'natural-gas'

// === 本体定义 ===

export const naturalGasOntology: Ontology = {
  id: ONTOLOGY_ID,
  name: '天然气销售本体',
  description: '覆盖天然气批发销售、终端销售、LNG/LPG销售、生产运行、气电新能源、工程建设等全业务域的企业级知识本体，支撑合同管理、计划调度、计量结算、安全应急、设备运维、工程项目的全链路数字化管理。',
  version: '1.0.0',
  status: 'published',
  icon: 'flame',
  color: '#16a34a',
  guide: '本本体覆盖天然气销售企业全业务域，包括市场开发、采购管理、生产运行、安全环保、工程建设等核心流程。操作时需遵循各业务域的标准作业流程和审批规范。',
  categories: [
    { name: 'region-org', label: '区域与组织', color: '#3b82f6' },
    { name: 'contract-order', label: '合同与订单', color: '#f97316' },
    { name: 'plan-settlement', label: '计划与结算', color: '#22c55e' },
    { name: 'production', label: '生产运行', color: '#eab308' },
    { name: 'logistics', label: '物流库存', color: '#a855f7' },
    { name: 'safety', label: '安全应急', color: '#ef4444' },
    { name: 'engineering', label: '工程建设', color: '#06b6d4' },
    { name: 'value-add', label: '增值业务', color: '#ec4899' },
    { name: 'personnel', label: '人员管理', color: '#6366f1' },
  ],
  createdAt: '2026-06-01',
  updatedAt: '2026-07-03',
}

// ============================================================
// Class 数据 (48 个类)
// ============================================================

const naturalGasClassesRaw: Omit<OntologyClass, 'isDeprecated' | 'disjointClassIds' | 'equivalentClassIds' | 'disjointUnionOf' | 'hasKey' | 'createdAt' | 'updatedAt'>[] = [
  // ── 区域与组织 ──
  {
    id: 'ng-administrative-region', ontologyId: ONTOLOGY_ID,
    name: 'AdministrativeRegion', label: '管辖区域',
    description: '天然气销售业务覆盖的地理区域划分，包括区域、省、市等层级，是市场开发、客户管理和资源调配的基础空间单元',
    icon: 'MapPin', iconColor: '#3b82f6', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-organization', ontologyId: ONTOLOGY_ID,
    name: 'Organization', label: '组织机构',
    description: '企业内部组织机构，包括公司总部、区域分公司、职能部门和基层单位，是业务管理和人员归属的组织载体',
    icon: 'Building2', iconColor: '#3b82f6', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-customer', ontologyId: ONTOLOGY_ID,
    name: 'Customer', label: '客户',
    description: '天然气销售业务的客户实体，包括工业用户、商业用户、居民用户、燃气电厂等，是销售合同和服务的核心对象',
    icon: 'Users', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-supplier', ontologyId: ONTOLOGY_ID,
    name: 'Supplier', label: '供应商',
    description: '天然气资源供应商，包括上游气田、LNG接收站供应商、管输供应商等，是采购合同和资源保障的关键合作伙伴',
    icon: 'Truck', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },

  // ── 合同与订单 ──
  {
    id: 'ng-contract', ontologyId: ONTOLOGY_ID,
    name: 'Contract', label: '合同',
    description: '合同基类，定义天然气购销、运输、工程、服务等各类合同共有的属性，包括签约方、金额、期限和履约状态',
    icon: 'FileText', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-sales-contract', ontologyId: ONTOLOGY_ID,
    name: 'SalesContract', label: '销售合同',
    description: '天然气销售合同，约定供气方与客户之间的气量、价格、交付周期和结算方式，是销售业务的法律依据',
    icon: 'FileCheck', iconColor: '#f97316', properties: [], parentClassId: 'ng-contract',
  },
  {
    id: 'ng-purchase-contract', ontologyId: ONTOLOGY_ID,
    name: 'PurchaseContract', label: '采购合同',
    description: '天然气采购合同，约定购气方与供应商之间的气源、采购量、价格公式和提气计划，是资源采购的法律依据',
    icon: 'FileInput', iconColor: '#f97316', properties: [], parentClassId: 'ng-contract',
  },
  {
    id: 'ng-sales-order', ontologyId: ONTOLOGY_ID,
    name: 'SalesOrder', label: '销售订单',
    description: '天然气销售订单，是销售合同的具体执行单据，记录每次供气的气量、价格和交付时间，驱动计量和结算流程',
    icon: 'ClipboardList', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-purchase-order', ontologyId: ONTOLOGY_ID,
    name: 'PurchaseOrder', label: '采购订单',
    description: '天然气采购订单，是采购合同的具体执行单据，记录每次提气的气量、价格和交付安排，驱动采购结算流程',
    icon: 'ClipboardCheck', iconColor: '#f97316', properties: [], parentClassId: undefined,
  },

  // ── 计划与结算 ──
  {
    id: 'ng-plan', ontologyId: ONTOLOGY_ID,
    name: 'Plan', label: '计划',
    description: '业务计划基类，定义天然气销售相关的用气计划、采购计划、调度计划共有的属性，是资源调配和供需平衡的核心依据',
    icon: 'Calendar', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-annual-plan', ontologyId: ONTOLOGY_ID,
    name: 'AnnualPlan', label: '年度计划',
    description: '年度天然气购销计划，确定全年天然气资源采购量和销售量的总体安排，是预算编制和资源保障的顶层规划',
    icon: 'CalendarRange', iconColor: '#22c55e', properties: [], parentClassId: 'ng-plan',
  },
  {
    id: 'ng-monthly-plan', ontologyId: ONTOLOGY_ID,
    name: 'MonthlyPlan', label: '月度计划',
    description: '月度天然气购销计划，将年度计划分解到月度，细化每日供气量安排，是日常调度和运营操作的直接依据',
    icon: 'CalendarDays', iconColor: '#22c55e', properties: [], parentClassId: 'ng-plan',
  },
  {
    id: 'ng-quarterly-plan', ontologyId: ONTOLOGY_ID,
    name: 'QuarterlyPlan', label: '季度计划',
    description: '季度天然气购销计划，在年度和月度计划之间承上启下，用于季度经营分析和资源滚动调整',
    icon: 'CalendarFold', iconColor: '#22c55e', properties: [], parentClassId: 'ng-plan',
  },
  {
    id: 'ng-dispatch-plan', ontologyId: ONTOLOGY_ID,
    name: 'DispatchPlan', label: '调度计划',
    description: '天然气日调度计划，根据月度计划和实时供需变化编制，指导管网运行、储气调峰和应急供气的日常操作',
    icon: 'Activity', iconColor: '#22c55e', properties: [], parentClassId: 'ng-plan',
  },
  {
    id: 'ng-settlement', ontologyId: ONTOLOGY_ID,
    name: 'Settlement', label: '结算单',
    description: '天然气购销结算单据，以计量数据为基础，按照合同约定的价格公式计算结算金额，是财务收付款的直接依据',
    icon: 'Receipt', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-price-record', ontologyId: ONTOLOGY_ID,
    name: 'PriceRecord', label: '价格记录',
    description: '天然气价格历史记录，追踪不同气源、不同客户类型的价格变动，支持价格趋势分析和定价策略优化',
    icon: 'TrendingUp', iconColor: '#22c55e', properties: [], parentClassId: undefined,
  },

  // ── 生产运行 ──
  {
    id: 'ng-station', ontologyId: ONTOLOGY_ID,
    name: 'Station', label: '站场',
    description: '天然气站场实体，包括LNG接收站、分输站、门站、调压站、储配站、加气站等，是输配管网的核心节点设施',
    icon: 'Factory', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-pipeline', ontologyId: ONTOLOGY_ID,
    name: 'Pipeline', label: '管道',
    description: '天然气管道，包括长输管线、高压管线、中压管线和低压庭院管网，是天然气输送的物理载体',
    icon: 'Route', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-equipment', ontologyId: ONTOLOGY_ID,
    name: 'Equipment', label: '设备',
    description: '站场和管网中的工艺设备，包括压缩机、调压器、阀门、过滤器、分离器、储罐等，是生产运行的基础资产',
    icon: 'Wrench', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-measuring-device', ontologyId: ONTOLOGY_ID,
    name: 'MeasuringDevice', label: '计量器具',
    description: '天然气流量计量器具，包括超声波流量计、涡轮流量计、腰轮流量计等，是贸易交接和管网运行数据采集的关键装置',
    icon: 'Gauge', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-gas-meter', ontologyId: ONTOLOGY_ID,
    name: 'GasMeter', label: '燃气表',
    description: '终端用户燃气表，安装在客户现场用于计量实际用气量，是终端销售计量和费用结算的基础设备',
    icon: 'GaugeCircle', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-measurement-record', ontologyId: ONTOLOGY_ID,
    name: 'MeasurementRecord', label: '计量记录',
    description: '天然气计量数据记录，记录各计量点的瞬时流量、累计气量、温度、压力等参数，是结算和管网分析的原始数据来源',
    icon: 'BarChart3', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-inspection-record', ontologyId: ONTOLOGY_ID,
    name: 'InspectionRecord', label: '巡检记录',
    description: '管道和站场的日常巡检记录，记录巡检路线、巡检点、设备运行参数和异常情况，是预防性维护的重要依据',
    icon: 'Search', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-maintenance-record', ontologyId: ONTOLOGY_ID,
    name: 'MaintenanceRecord', label: '检修记录',
    description: '设备、管道和站场的计划性检修和故障维修记录，包含检修内容、更换部件、试运行结果，是设备全生命周期管理的关键数据',
    icon: 'Wrench', iconColor: '#eab308', properties: [], parentClassId: undefined,
  },

  // ── 物流库存 ──
  {
    id: 'ng-vehicle', ontologyId: ONTOLOGY_ID,
    name: 'Vehicle', label: '车辆',
    description: 'LNG/LPG运输车辆，包括LNG槽车、LPG罐车、CNG管束车等，是液态天然气和液化石油气陆路运输的主要工具',
    icon: 'Truck', iconColor: '#a855f7', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-logistics-order', ontologyId: ONTOLOGY_ID,
    name: 'LogisticsOrder', label: '物流运单',
    description: 'LNG/LPG运输运单，记录每次运输的发货站、收货方、运输量、车辆信息和运输状态，是物流管理和运费结算的依据',
    icon: 'Package', iconColor: '#a855f7', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-inventory-record', ontologyId: ONTOLOGY_ID,
    name: 'InventoryRecord', label: '库存记录',
    description: '天然气库存出入库记录，包括LNG储罐液位变化、LPG钢瓶出入库、管存气量等，是库存盘点和损耗分析的基础',
    icon: 'PackageOpen', iconColor: '#a855f7', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-cylinder', ontologyId: ONTOLOGY_ID,
    name: 'Cylinder', label: '钢瓶',
    description: 'LPG钢瓶，用于液化石油气的存储、运输和终端配送，需定期进行安全检验和报废管理',
    icon: 'Circle', iconColor: '#a855f7', properties: [], parentClassId: undefined,
  },

  // ── 安全应急 ──
  {
    id: 'ng-safety-inspection', ontologyId: ONTOLOGY_ID,
    name: 'SafetyInspection', label: '安全巡检',
    description: '安全生产巡检记录，针对站场、管道、设备进行定期安全检查，识别潜在风险和不安全行为，推动隐患整改',
    icon: 'ShieldCheck', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-safety-hazard', ontologyId: ONTOLOGY_ID,
    name: 'SafetyHazard', label: '安全隐患',
    description: '安全隐患记录，登记检查发现的各类安全隐患，包括隐患等级、类型、整改要求和整改追踪，实现隐患闭环管理',
    icon: 'AlertTriangle', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-accident-event', ontologyId: ONTOLOGY_ID,
    name: 'AccidentEvent', label: '事故事件',
    description: '安全生产事故和异常事件记录，记录事故发生时间、地点、类型、影响范围和应急处置措施，是事故分析和预防的数据基础',
    icon: 'Siren', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-risk-assessment', ontologyId: ONTOLOGY_ID,
    name: 'RiskAssessment', label: '风险评估',
    description: '安全风险评估报告，识别和评估站场、管道、作业活动的安全风险等级，制定风险管控措施，是企业风险分级管控的核心依据',
    icon: 'ShieldAlert', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-safety-audit', ontologyId: ONTOLOGY_ID,
    name: 'SafetyAudit', label: '安全审核',
    description: '安全管理体系审核记录，包括内部审核、外部审核和专项审核，评估安全管理体系运行的有效性和符合性',
    icon: 'ClipboardCheck', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-emergency-plan', ontologyId: ONTOLOGY_ID,
    name: 'EmergencyPlan', label: '应急预案',
    description: '安全生产应急预案，针对天然气泄漏、火灾爆炸、自然灾害等制定应急响应程序，是应急管理的纲领性文件',
    icon: 'FileWarning', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-emergency-supply', ontologyId: ONTOLOGY_ID,
    name: 'EmergencySupply', label: '应急物资',
    description: '应急物资和设备，包括防护服、检测仪、堵漏工具、消防器材等，是应急响应的物资保障',
    icon: 'Package', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-drill-record', ontologyId: ONTOLOGY_ID,
    name: 'DrillRecord', label: '演练记录',
    description: '应急演练记录，记录演练类型、时间、参与人员、演练过程和效果评价，是检验和提升应急能力的重要手段',
    icon: 'Activity', iconColor: '#ef4444', properties: [], parentClassId: undefined,
  },

  // ── 工程建设 ──
  {
    id: 'ng-project', ontologyId: ONTOLOGY_ID,
    name: 'Project', label: '工程项目',
    description: '工程建设项目，包括管道建设、站场建设、技术改造和改扩建工程等，覆盖从立项到竣工验收的全过程管理',
    icon: 'HardHat', iconColor: '#06b6d4', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-design', ontologyId: ONTOLOGY_ID,
    name: 'Design', label: '工程设计',
    description: '工程设计文件，包括可行性研究、初步设计、施工图设计等，是工程建设的技术依据和质量基础',
    icon: 'PenTool', iconColor: '#06b6d4', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-construction', ontologyId: ONTOLOGY_ID,
    name: 'Construction', label: '施工',
    description: '工程施工阶段的管理实体，记录施工进度、质量检验、安全管理和现场变更，确保工程按设计要求和施工规范实施',
    icon: 'Hammer', iconColor: '#06b6d4', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-acceptance', ontologyId: ONTOLOGY_ID,
    name: 'Acceptance', label: '验收',
    description: '工程竣工验收记录，包括中间验收、竣工预验收和正式验收，确保工程质量符合设计和规范要求后交付使用',
    icon: 'CheckCircle', iconColor: '#06b6d4', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-energy-project', ontologyId: ONTOLOGY_ID,
    name: 'EnergyProject', label: '能源项目',
    description: '气电和新能源项目，包括天然气发电、分布式能源、光伏、风电等综合能源项目，是能源转型和多元化发展的重要方向',
    icon: 'Zap', iconColor: '#06b6d4', properties: [], parentClassId: undefined,
  },

  // ── 增值业务 ──
  {
    id: 'ng-store', ontologyId: ONTOLOGY_ID,
    name: 'Store', label: '店铺',
    description: '增值业务销售店铺/网点，包括燃气具销售门店、服务大厅、线上商城等，是增值业务客户触达和服务交付的物理渠道',
    icon: 'Store', iconColor: '#ec4899', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-product', ontologyId: ONTOLOGY_ID,
    name: 'Product', label: '商品',
    description: '增值业务销售的燃气具及相关商品，包括燃气灶、热水器、壁挂炉、油烟机、报警器等，是增值业务的核心货品',
    icon: 'ShoppingBag', iconColor: '#ec4899', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-product-order', ontologyId: ONTOLOGY_ID,
    name: 'ProductOrder', label: '商品订单',
    description: '增值业务商品销售订单，记录客户购买燃气具及相关商品的交易信息，包括商品明细、金额、配送和安装服务',
    icon: 'ShoppingCart', iconColor: '#ec4899', properties: [], parentClassId: undefined,
  },

  // ── 人员管理 ──
  {
    id: 'ng-personnel', ontologyId: ONTOLOGY_ID,
    name: 'Personnel', label: '人员',
    description: '企业从业人员，包括管理人员、技术人员、操作人员和运维人员，是各类业务活动的执行主体',
    icon: 'UserRound', iconColor: '#6366f1', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-personnel-certification', ontologyId: ONTOLOGY_ID,
    name: 'PersonnelCertification', label: '人员资质',
    description: '从业人员资质和证书，包括特种设备操作证、安全资格证、职业技能等级证书等，是人员合规上岗的必要条件',
    icon: 'Award', iconColor: '#6366f1', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-work-order', ontologyId: ONTOLOGY_ID,
    name: 'WorkOrder', label: '工单',
    description: '作业工单，用于派发、跟踪和记录各类作业任务，包括抢修工单、维修工单、安装工单和抄表工单等',
    icon: 'ClipboardList', iconColor: '#6366f1', properties: [], parentClassId: undefined,
  },
  {
    id: 'ng-customer-service', ontologyId: ONTOLOGY_ID,
    name: 'CustomerService', label: '客服记录',
    description: '客户服务记录，包括客户投诉、咨询、报修、建议等服务请求，记录处理过程和结果，是客户满意度管理的重要依据',
    icon: 'Headphones', iconColor: '#6366f1', properties: [], parentClassId: undefined,
  },
]

// ============================================================
// Property 数据 (约 120 个属性)
// ============================================================

// 辅助函数：创建多类绑定的属性
function mp(
  id: string,
  name: string,
  description: string,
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

const naturalGasProperties: Property[] = [
  // ── 通用属性 ──
  mp('ng-prop-1', '名称', '实体的中文名称或全称', 'text', [
    { classId: 'ng-administrative-region', required: true },
    { classId: 'ng-organization', required: true },
    { classId: 'ng-customer', required: true },
    { classId: 'ng-supplier', required: true },
    { classId: 'ng-station', required: true },
    { classId: 'ng-store', required: true },
    { classId: 'ng-product', required: true },
  ]),
  mp('ng-prop-2', '描述', '实体的详细描述或说明信息', 'text', [
    { classId: 'ng-administrative-region', required: false },
    { classId: 'ng-organization', required: false },
    { classId: 'ng-project', required: false },
    { classId: 'ng-emergency-plan', required: true },
  ]),
  sp('ng-prop-3', '编号', '业务编号或编码，用于唯一标识', 'text', 'ng-contract', true),
  mp('ng-prop-4', '状态', '当前业务状态', 'text', [
    { classId: 'ng-contract', required: true },
    { classId: 'ng-sales-order', required: true },
    { classId: 'ng-purchase-order', required: true },
    { classId: 'ng-settlement', required: true },
    { classId: 'ng-work-order', required: true },
    { classId: 'ng-product-order', required: true },
  ]),

  // ── 区域与组织 ──
  sp('ng-prop-10', '区域编码', '管辖区域的标准编码', 'text', 'ng-administrative-region', false),
  sp('ng-prop-11', '区域类型', '区域类型：大区/省/市/县', 'text', 'ng-administrative-region', true),
  sp('ng-prop-12', '上级区域', '上级管辖区域名称', 'text', 'ng-administrative-region', false),
  sp('ng-prop-13', '组织机构类型', '组织类型：公司/分公司/部门/基层单位', 'text', 'ng-organization', true),
  mp('ng-prop-14', '联系电话', '联系电话号码', 'text', [
    { classId: 'ng-organization', required: false },
    { classId: 'ng-customer', required: true },
    { classId: 'ng-supplier', required: true },
    { classId: 'ng-personnel', required: false },
    { classId: 'ng-store', required: true },
  ]),
  mp('ng-prop-15', '地址', '物理地址或注册地址', 'text', [
    { classId: 'ng-organization', required: false },
    { classId: 'ng-customer', required: true },
    { classId: 'ng-supplier', required: false },
    { classId: 'ng-station', required: true },
    { classId: 'ng-store', required: true },
  ]),
  sp('ng-prop-16', '统一社会信用代码', '企业统一社会信用代码', 'text', 'ng-organization', false),

  // ── 客户与供应商 ──
  sp('ng-prop-17', '客户类型', '客户类型：工业/商业/居民/燃气电厂/CNG加气站', 'text', 'ng-customer', true),
  sp('ng-prop-18', '客户等级', '客户重要等级：战略/重点/普通/潜在', 'text', 'ng-customer', false),
  sp('ng-prop-19', '用气性质', '用气性质：连续/可中断/季节性/调峰', 'text', 'ng-customer', true),
  sp('ng-prop-20', '年用气量', '年度预计用气量（万方）', 'decimal', 'ng-customer', false),
  sp('ng-prop-21', '供应商类型', '供应商类型：气田直供/LNG供应商/管输商/贸易商', 'text', 'ng-supplier', true),
  sp('ng-prop-22', '供应能力', '日最大供应能力（万方/天）', 'decimal', 'ng-supplier', true),

  // ── 合同 ──
  mp('ng-prop-23', '合同金额', '合同总金额（万元）', 'decimal', [
    { classId: 'ng-contract', required: true },
    { classId: 'ng-sales-contract', required: true },
    { classId: 'ng-purchase-contract', required: true },
  ]),
  sp('ng-prop-24', '签订日期', '合同签订日期', 'date', 'ng-contract', true),
  sp('ng-prop-25', '生效日期', '合同生效日期', 'date', 'ng-contract', true),
  sp('ng-prop-26', '截止日期', '合同截止日期/到期日', 'date', 'ng-contract', true),
  mp('ng-prop-27', '合同类型', '合同分类：长期/年度/短期/现货', 'text', [
    { classId: 'ng-contract', required: true },
    { classId: 'ng-sales-contract', required: true },
    { classId: 'ng-purchase-contract', required: true },
  ]),
  mp('ng-prop-28', '履约状态', '合同履约状态：正常/预警/违约/完成/终止', 'text', [
    { classId: 'ng-contract', required: false },
    { classId: 'ng-sales-contract', required: false },
    { classId: 'ng-purchase-contract', required: false },
  ]),

  // ── 订单 ──
  mp('ng-prop-29', '订单数量', '订单涉及的气量（万方）', 'decimal', [
    { classId: 'ng-sales-order', required: true },
    { classId: 'ng-purchase-order', required: true },
  ]),
  mp('ng-prop-30', '单价', '天然气单价（元/方）', 'decimal', [
    { classId: 'ng-sales-order', required: true },
    { classId: 'ng-purchase-order', required: true },
    { classId: 'ng-price-record', required: true },
  ]),
  mp('ng-prop-31', '总金额', '订单/结算总金额（万元）', 'decimal', [
    { classId: 'ng-sales-order', required: true },
    { classId: 'ng-purchase-order', required: true },
    { classId: 'ng-settlement', required: true },
  ]),
  sp('ng-prop-32', '交付日期', '订单交付截止日期', 'date', 'ng-sales-order', true),

  // ── 计划 ──
  mp('ng-prop-33', '计划类型', '计划分类：销售计划/采购计划/调峰计划', 'text', [
    { classId: 'ng-plan', required: true },
    { classId: 'ng-annual-plan', required: true },
    { classId: 'ng-monthly-plan', required: true },
    { classId: 'ng-dispatch-plan', required: false },
  ]),
  mp('ng-prop-34', '计划周期', '计划覆盖的时间周期描述', 'text', [
    { classId: 'ng-plan', required: true },
    { classId: 'ng-annual-plan', required: false },
    { classId: 'ng-monthly-plan', required: true },
  ]),
  mp('ng-prop-35', '计划气量', '计划天然气量（万方）', 'decimal', [
    { classId: 'ng-plan', required: true },
    { classId: 'ng-annual-plan', required: true },
    { classId: 'ng-monthly-plan', required: true },
    { classId: 'ng-dispatch-plan', required: true },
  ]),
  mp('ng-prop-36', '实际完成量', '实际完成的气量（万方）', 'decimal', [
    { classId: 'ng-plan', required: false },
    { classId: 'ng-monthly-plan', required: false },
  ]),
  mp('ng-prop-37', '完成率', '计划完成百分比', 'decimal', [
    { classId: 'ng-plan', required: false },
    { classId: 'ng-monthly-plan', required: false },
  ]),

  // ── 结算 ──
  sp('ng-prop-38', '结算日期', '结算单据的日期', 'date', 'ng-settlement', true),
  sp('ng-prop-39', '结算类型', '结算类型：预付款/月度结算/季度结算/年度清算', 'text', 'ng-settlement', true),
  sp('ng-prop-40', '结算周期', '结算起止时间范围', 'text', 'ng-settlement', true),

  // ── 计量 ──
  sp('ng-prop-41', '计量值', '计量数值读数', 'decimal', 'ng-measurement-record', true),
  sp('ng-prop-42', '计量单位', '计量单位：万方/吨', 'text', 'ng-measurement-record', true),
  sp('ng-prop-43', '计量时间', '计量数据采集时间', 'datetime', 'ng-measurement-record', true),
  sp('ng-prop-44', '计量类型', '计量类型：贸易交接/内部考核/管网监控', 'text', 'ng-measurement-record', false),

  // ── 计量器具 ──
  mp('ng-prop-45', '器具类型', '计量器具类型', 'text', [
    { classId: 'ng-measuring-device', required: true },
    { classId: 'ng-gas-meter', required: true },
  ]),
  mp('ng-prop-46', '器具型号', '器具的生产型号', 'text', [
    { classId: 'ng-measuring-device', required: false },
    { classId: 'ng-equipment', required: true },
  ]),
  mp('ng-prop-47', '检定日期', '上次计量检定日期', 'date', [
    { classId: 'ng-measuring-device', required: true },
    { classId: 'ng-gas-meter', required: true },
  ]),
  mp('ng-prop-48', '下次检定日期', '下次计量检定到期日', 'date', [
    { classId: 'ng-measuring-device', required: true },
    { classId: 'ng-gas-meter', required: true },
  ]),

  // ── 站场 ──
  sp('ng-prop-49', '站场类型', '站场类型：LNG接收站/分输站/门站/调压站/储配站/加气站', 'text', 'ng-station', true),
  sp('ng-prop-50', '站场规模', '设计处理能力（万方/天或万吨/年）', 'decimal', 'ng-station', false),
  sp('ng-prop-51', '投产日期', '站场正式投产日期', 'date', 'ng-station', false),
  sp('ng-prop-52', '日处理能力', '日最大处理能力', 'decimal', 'ng-station', false),

  // ── 管道 ──
  sp('ng-prop-53', '管道长度', '管道总长度（公里）', 'decimal', 'ng-pipeline', true),
  sp('ng-prop-54', '管径', '管道公称直径（毫米）', 'decimal', 'ng-pipeline', true),
  sp('ng-prop-55', '管道材质', '管道材质：钢管/PE管/铸铁管', 'text', 'ng-pipeline', true),
  sp('ng-prop-56', '设计压力', '管道设计压力（MPa）', 'decimal', 'ng-pipeline', true),
  sp('ng-prop-57', '运行压力', '管道运行压力（MPa）', 'decimal', 'ng-pipeline', false),
  sp('ng-prop-58', '输送介质', '输送介质：天然气/LNG/LPG', 'text', 'ng-pipeline', false),

  // ── 设备 ──
  sp('ng-prop-59', '设备类型', '设备类型：压缩机/调压器/阀门/分离器/储罐/加热炉', 'text', 'ng-equipment', true),
  mp('ng-prop-60', '生产厂家', '设备/车辆的生产制造商', 'text', [
    { classId: 'ng-equipment', required: false },
    { classId: 'ng-measuring-device', required: false },
    { classId: 'ng-vehicle', required: false },
  ]),
  sp('ng-prop-61', '安装日期', '设备安装投用日期', 'date', 'ng-equipment', false),
  sp('ng-prop-62', '使用年限', '设备设计使用年限（年）', 'integer', 'ng-equipment', false),

  // ── 车辆 ──
  sp('ng-prop-63', '车牌号', '车辆牌照号码', 'text', 'ng-vehicle', true),
  sp('ng-prop-64', '车辆类型', '车辆类型：LNG槽车/LPG罐车/CNG管束车', 'text', 'ng-vehicle', true),
  sp('ng-prop-65', '载重量', '车辆核定载重量（吨）', 'decimal', 'ng-vehicle', true),

  // ── 物流 ──
  sp('ng-prop-66', '运单号', '物流运单编号', 'text', 'ng-logistics-order', true),
  sp('ng-prop-67', '发货地', '货物始发地点', 'text', 'ng-logistics-order', true),
  sp('ng-prop-68', '收货地', '货物接收地点', 'text', 'ng-logistics-order', true),
  sp('ng-prop-69', '运输量', '运输气量/货量', 'decimal', 'ng-logistics-order', true),

  // ── 库存 ──
  sp('ng-prop-70', '出入库类型', '库存操作类型：入库/出库/盘库/调拨', 'text', 'ng-inventory-record', true),
  sp('ng-prop-71', '出入库数量', '出入库操作数量', 'decimal', 'ng-inventory-record', true),
  sp('ng-prop-72', '出入库日期', '出入库操作日期', 'date', 'ng-inventory-record', true),
  sp('ng-prop-73', '库存余量', '当前库存剩余量', 'decimal', 'ng-inventory-record', false),

  // ── 钢瓶 ──
  sp('ng-prop-74', '钢瓶编号', '钢瓶唯一编号', 'text', 'ng-cylinder', true),
  sp('ng-prop-75', '钢瓶规格', '钢瓶规格：5kg/15kg/50kg', 'text', 'ng-cylinder', true),
  sp('ng-prop-76', '充装介质', '充装介质类型：LPG/丙烷', 'text', 'ng-cylinder', false),
  sp('ng-prop-77', '下次检验日期', '钢瓶下次定期检验日期', 'date', 'ng-cylinder', true),

  // ── 安全巡检 ──
  mp('ng-prop-78', '巡检时间', '巡检执行时间', 'date', [
    { classId: 'ng-safety-inspection', required: true },
    { classId: 'ng-inspection-record', required: true },
  ]),
  mp('ng-prop-79', '巡检类型', '巡检类型：日常/专项/季节性/节假日', 'text', [
    { classId: 'ng-safety-inspection', required: true },
    { classId: 'ng-inspection-record', required: true },
  ]),
  mp('ng-prop-80', '巡检结果', '巡检结论：正常/异常/需整改', 'text', [
    { classId: 'ng-safety-inspection', required: true },
    { classId: 'ng-inspection-record', required: true },
  ]),

  // ── 隐患 ──
  sp('ng-prop-81', '隐患等级', '隐患严重等级：一般/较大/重大', 'text', 'ng-safety-hazard', true),
  sp('ng-prop-82', '隐患类型', '隐患分类：设备设施/安全管理/作业环境/人员行为', 'text', 'ng-safety-hazard', true),
  sp('ng-prop-83', '隐患来源', '隐患发现来源：巡检/检查/举报/监控', 'text', 'ng-safety-hazard', false),
  sp('ng-prop-84', '整改状态', '整改状态：待整改/整改中/已完成/已验收', 'text', 'ng-safety-hazard', true),
  sp('ng-prop-85', '整改期限', '整改完成截止日期', 'date', 'ng-safety-hazard', true),

  // ── 事故 ──
  sp('ng-prop-86', '事故等级', '事故等级：一般/较大/重大/特大', 'text', 'ng-accident-event', true),
  sp('ng-prop-87', '事故类型', '事故类型：泄漏/火灾/爆炸/中毒/其他', 'text', 'ng-accident-event', true),
  sp('ng-prop-88', '发生时间', '事故发生时间', 'datetime', 'ng-accident-event', true),
  sp('ng-prop-89', '伤亡人数', '事故伤亡人数', 'integer', 'ng-accident-event', false),
  sp('ng-prop-90', '经济损失', '事故直接经济损失（万元）', 'decimal', 'ng-accident-event', false),

  // ── 风险评估 ──
  sp('ng-prop-91', '风险等级', '风险等级：低/中/高/极高', 'text', 'ng-risk-assessment', true),
  sp('ng-prop-92', '风险类型', '风险分类：工艺安全/设备失效/自然灾害/人为因素', 'text', 'ng-risk-assessment', true),
  sp('ng-prop-93', '评估日期', '风险评估完成日期', 'date', 'ng-risk-assessment', true),
  sp('ng-prop-94', '是否重大危险源', '是否属于重大危险源', 'boolean', 'ng-risk-assessment', false),

  // ── 应急预案 ──
  sp('ng-prop-95', '预案等级', '应急预案等级：综合/专项/现场处置', 'text', 'ng-emergency-plan', true),
  sp('ng-prop-96', '适用场景', '预案适用的突发事件场景', 'text', 'ng-emergency-plan', true),
  sp('ng-prop-97', '预案版本', '预案版本号', 'text', 'ng-emergency-plan', false),

  // ── 应急物资 ──
  sp('ng-prop-98', '物资类别', '应急物资类别：防护/检测/堵漏/消防/通讯', 'text', 'ng-emergency-supply', true),
  sp('ng-prop-99', '库存数量', '物资当前库存数量', 'decimal', 'ng-emergency-supply', true),
  sp('ng-prop-100', '存放位置', '物资存放具体位置', 'text', 'ng-emergency-supply', true),

  // ── 演练 ──
  sp('ng-prop-101', '演练类型', '演练类型：桌面/实战/专项/综合', 'text', 'ng-drill-record', true),
  sp('ng-prop-102', '演练日期', '演练实际日期', 'date', 'ng-drill-record', true),
  sp('ng-prop-103', '参演人数', '参与演练的总人数', 'integer', 'ng-drill-record', false),
  sp('ng-prop-104', '演练评价', '演练效果评价：优秀/良好/合格/不合格', 'text', 'ng-drill-record', false),

  // ── 工程 ──
  mp('ng-prop-105', '项目类型', '项目分类：新建/改扩建/技改/维修', 'text', [
    { classId: 'ng-project', required: true },
    { classId: 'ng-energy-project', required: true },
  ]),
  mp('ng-prop-106', '项目预算', '项目批准预算（万元）', 'decimal', [
    { classId: 'ng-project', required: true },
    { classId: 'ng-energy-project', required: true },
  ]),
  mp('ng-prop-107', '开始日期', '项目/施工开始日期', 'date', [
    { classId: 'ng-project', required: true },
    { classId: 'ng-construction', required: true },
  ]),
  mp('ng-prop-108', '结束日期', '项目/施工计划结束日期', 'date', [
    { classId: 'ng-project', required: false },
    { classId: 'ng-construction', required: false },
  ]),
  mp('ng-prop-109', '完成进度', '项目/施工完成进度百分比', 'decimal', [
    { classId: 'ng-project', required: false },
    { classId: 'ng-construction', required: false },
  ]),

  // ── 设计 ──
  sp('ng-prop-110', '设计阶段', '设计阶段：可研/初设/施工图', 'text', 'ng-design', true),
  sp('ng-prop-111', '设计单位', '设计承担单位名称', 'text', 'ng-design', true),

  // ── 施工 ──
  sp('ng-prop-112', '施工单位', '施工承包单位名称', 'text', 'ng-construction', true),
  sp('ng-prop-113', '施工类型', '施工类型：管道敷设/站场建设/设备安装', 'text', 'ng-construction', true),

  // ── 验收 ──
  sp('ng-prop-114', '验收日期', '验收实际日期', 'date', 'ng-acceptance', true),
  sp('ng-prop-115', '验收结果', '验收结论：合格/不合格/整改后复验', 'text', 'ng-acceptance', true),
  sp('ng-prop-116', '验收类型', '验收类型：中间验收/竣工预验收/正式验收', 'text', 'ng-acceptance', true),

  // ── 商品 ──
  sp('ng-prop-117', '商品分类', '商品分类：灶具/热水器/壁挂炉/油烟机/报警器', 'text', 'ng-product', true),
  sp('ng-prop-118', '商品价格', '商品销售价格（元）', 'decimal', 'ng-product', true),
  sp('ng-prop-119', '规格型号', '商品规格型号', 'text', 'ng-product', false),

  // ── 商品订单 ──
  sp('ng-prop-120', '订单金额', '商品订单金额（元）', 'decimal', 'ng-product-order', true),
  sp('ng-prop-121', '支付方式', '支付方式：现金/微信/支付宝/银行卡', 'text', 'ng-product-order', false),

  // ── 人员 ──
  sp('ng-prop-122', '岗位', '人员所属岗位/职务', 'text', 'ng-personnel', true),
  sp('ng-prop-123', '入职日期', '人员入职日期', 'date', 'ng-personnel', false),

  // ── 人员资质 ──
  sp('ng-prop-124', '证书类型', '证书类型：特种设备操作/安全管理/职业资格', 'text', 'ng-personnel-certification', true),
  sp('ng-prop-125', '证书编号', '资质证书编号', 'text', 'ng-personnel-certification', true),
  sp('ng-prop-126', '有效期至', '证书有效期截止日期', 'date', 'ng-personnel-certification', true),

  // ── 工单 ──
  sp('ng-prop-127', '工单类型', '工单类型：抢修/维修/安装/抄表/安检', 'text', 'ng-work-order', true),
  sp('ng-prop-128', '指派人', '工单指派的执行人员', 'text', 'ng-work-order', true),
  sp('ng-prop-129', '完成时间', '工单实际完成时间', 'datetime', 'ng-work-order', false),

  // ── 客服 ──
  sp('ng-prop-130', '客服类型', '服务类型：投诉/咨询/报修/建议/表扬', 'text', 'ng-customer-service', true),
  sp('ng-prop-131', '处理状态', '客服处理状态：待处理/处理中/已完成/已回访', 'text', 'ng-customer-service', true),
  sp('ng-prop-132', '投诉内容', '客户投诉或服务请求的主要内容', 'text', 'ng-customer-service', false),

  // ── 价格 ──
  sp('ng-prop-133', '价格类型', '价格分类：门站价/批发价/终端价/调峰价', 'text', 'ng-price-record', true),
  sp('ng-prop-134', '气源类型', '天然气气源类型：管道气/LNG/煤层气/页岩气', 'text', 'ng-price-record', false),

  // ── 检修 ──
  sp('ng-prop-135', '检修类型', '检修类型：计划检修/故障抢修/大修/项修', 'text', 'ng-maintenance-record', true),
  sp('ng-prop-136', '检修日期', '检修执行日期', 'date', 'ng-maintenance-record', true),
  sp('ng-prop-137', '检修结果', '检修后结果：正常/需后续跟踪/需更换', 'text', 'ng-maintenance-record', false),

  // ── 安全审核 ──
  sp('ng-prop-138', '审核日期', '安全审核日期', 'date', 'ng-safety-audit', true),
  sp('ng-prop-139', '审核类型', '审核类型：内部审核/外部审核/HSE审核', 'text', 'ng-safety-audit', true),
  sp('ng-prop-140', '审核结论', '审核结论：符合/基本符合/不符合', 'text', 'ng-safety-audit', true),
  sp('ng-prop-141', '不符合项数', '审核发现的不符合项数量', 'integer', 'ng-safety-audit', false),

  // ── 能源项目 ──
  sp('ng-prop-142', '能源类型', '能源类型：气电/分布式能源/光伏/风电/储能', 'text', 'ng-energy-project', true),
  sp('ng-prop-143', '装机容量', '装机容量（MW）', 'decimal', 'ng-energy-project', true),

  // ── 调度 ──
  sp('ng-prop-144', '调度周期', '调度周期：日调度/周调度', 'text', 'ng-dispatch-plan', true),
  sp('ng-prop-145', '调度优先级', '调度优先级：一级保供/二级保供/可中断', 'text', 'ng-dispatch-plan', true),
  sp('ng-prop-146', '日供气量', '日计划供气量（万方）', 'decimal', 'ng-dispatch-plan', true),
]

// ============================================================
// Relation 数据 (40 条关系)
// ============================================================

const naturalGasRelations: Relation[] = [
  // ── 区域与组织 ──
  { id: 'ng-rel-1', ontologyId: ONTOLOGY_ID, name: 'belongsToRegion', description: '客户归属管辖区域', endpoints: [{ sourceClassId: 'ng-customer', targetClassId: 'ng-administrative-region' }], properties: ['Functional'] },
  { id: 'ng-rel-2', ontologyId: ONTOLOGY_ID, name: 'locatedInRegion', description: '供应商所在管辖区域', endpoints: [{ sourceClassId: 'ng-supplier', targetClassId: 'ng-administrative-region' }], properties: ['Functional'] },
  { id: 'ng-rel-3', ontologyId: ONTOLOGY_ID, name: 'orgInRegion', description: '组织机构所属管辖区域', endpoints: [{ sourceClassId: 'ng-organization', targetClassId: 'ng-administrative-region' }], properties: ['Functional'] },

  // ── 合同 ──
  { id: 'ng-rel-4', ontologyId: ONTOLOGY_ID, name: 'contractWithCustomer', description: '销售合同对应客户', endpoints: [{ sourceClassId: 'ng-sales-contract', targetClassId: 'ng-customer' }], properties: ['Functional'] },
  { id: 'ng-rel-5', ontologyId: ONTOLOGY_ID, name: 'contractWithSupplier', description: '采购合同对应供应商', endpoints: [{ sourceClassId: 'ng-purchase-contract', targetClassId: 'ng-supplier' }], properties: ['Functional'] },
  { id: 'ng-rel-6', ontologyId: ONTOLOGY_ID, name: 'generatesOrder', description: '销售合同生成销售订单', endpoints: [{ sourceClassId: 'ng-sales-contract', targetClassId: 'ng-sales-order' }], properties: ['InvFunc'] },
  { id: 'ng-rel-7', ontologyId: ONTOLOGY_ID, name: 'generatesPurchaseOrder', description: '采购合同生成采购订单', endpoints: [{ sourceClassId: 'ng-purchase-contract', targetClassId: 'ng-purchase-order' }], properties: ['InvFunc'] },

  // ── 计划 ──
  { id: 'ng-rel-8', ontologyId: ONTOLOGY_ID, name: 'decomposesTo', description: '年度计划分解为月度计划', endpoints: [{ sourceClassId: 'ng-annual-plan', targetClassId: 'ng-monthly-plan' }], properties: ['InvFunc'] },
  { id: 'ng-rel-9', ontologyId: ONTOLOGY_ID, name: 'decomposesToQuarterly', description: '年度计划分解为季度计划', endpoints: [{ sourceClassId: 'ng-annual-plan', targetClassId: 'ng-quarterly-plan' }], properties: ['InvFunc'] },
  { id: 'ng-rel-10', ontologyId: ONTOLOGY_ID, name: 'basedOnPlan', description: '订单基于月度计划', endpoints: [{ sourceClassId: 'ng-sales-order', targetClassId: 'ng-monthly-plan' }], properties: [] },
  { id: 'ng-rel-11', ontologyId: ONTOLOGY_ID, name: 'dispatchBasedOn', description: '调度计划基于月度计划', endpoints: [{ sourceClassId: 'ng-dispatch-plan', targetClassId: 'ng-monthly-plan' }], properties: ['Functional'] },

  // ── 结算 ──
  { id: 'ng-rel-12', ontologyId: ONTOLOGY_ID, name: 'settlesOrder', description: '结算单对应销售订单', endpoints: [{ sourceClassId: 'ng-settlement', targetClassId: 'ng-sales-order' }], properties: ['Functional'] },
  { id: 'ng-rel-13', ontologyId: ONTOLOGY_ID, name: 'settlesContract', description: '结算单对应合同', endpoints: [{ sourceClassId: 'ng-settlement', targetClassId: 'ng-sales-contract' }], properties: ['Functional'] },

  // ── 计量 ──
  { id: 'ng-rel-14', ontologyId: ONTOLOGY_ID, name: 'measuredAt', description: '计量记录产生于站场', endpoints: [{ sourceClassId: 'ng-measurement-record', targetClassId: 'ng-station' }], properties: ['Functional'] },
  { id: 'ng-rel-15', ontologyId: ONTOLOGY_ID, name: 'usesDevice', description: '计量记录使用计量器具', endpoints: [{ sourceClassId: 'ng-measurement-record', targetClassId: 'ng-measuring-device' }], properties: ['Functional'] },
  { id: 'ng-rel-16', ontologyId: ONTOLOGY_ID, name: 'meterInstalledAt', description: '燃气表安装于客户', endpoints: [{ sourceClassId: 'ng-gas-meter', targetClassId: 'ng-customer' }], properties: ['Functional'] },

  // ── 站场与管道 ──
  { id: 'ng-rel-17', ontologyId: ONTOLOGY_ID, name: 'connectsStation', description: '管道连接站场', endpoints: [{ sourceClassId: 'ng-pipeline', targetClassId: 'ng-station' }], properties: [] },
  { id: 'ng-rel-18', ontologyId: ONTOLOGY_ID, name: 'stationInRegion', description: '站场所属管辖区域', endpoints: [{ sourceClassId: 'ng-station', targetClassId: 'ng-administrative-region' }], properties: ['Functional'] },

  // ── 设备 ──
  { id: 'ng-rel-19', ontologyId: ONTOLOGY_ID, name: 'installedAt', description: '设备安装于站场', endpoints: [{ sourceClassId: 'ng-equipment', targetClassId: 'ng-station' }], properties: ['Functional'] },
  { id: 'ng-rel-20', ontologyId: ONTOLOGY_ID, name: 'deviceAtStation', description: '计量器具安装于站场', endpoints: [{ sourceClassId: 'ng-measuring-device', targetClassId: 'ng-station' }], properties: ['Functional'] },

  // ── 物流 ──
  { id: 'ng-rel-21', ontologyId: ONTOLOGY_ID, name: 'usesVehicle', description: '物流运单使用车辆', endpoints: [{ sourceClassId: 'ng-logistics-order', targetClassId: 'ng-vehicle' }], properties: ['Functional'] },
  { id: 'ng-rel-22', ontologyId: ONTOLOGY_ID, name: 'shipsFrom', description: '物流运单发货站场', endpoints: [{ sourceClassId: 'ng-logistics-order', targetClassId: 'ng-station' }], properties: ['Functional'] },
  { id: 'ng-rel-23', ontologyId: ONTOLOGY_ID, name: 'deliversTo', description: '物流运单送达客户', endpoints: [{ sourceClassId: 'ng-logistics-order', targetClassId: 'ng-customer' }], properties: ['Functional'] },

  // ── 库存 ──
  { id: 'ng-rel-24', ontologyId: ONTOLOGY_ID, name: 'stockAt', description: '库存记录关联站场', endpoints: [{ sourceClassId: 'ng-inventory-record', targetClassId: 'ng-station' }], properties: ['Functional'] },
  { id: 'ng-rel-25', ontologyId: ONTOLOGY_ID, name: 'cylinderBelongsTo', description: '钢瓶归属客户', endpoints: [{ sourceClassId: 'ng-cylinder', targetClassId: 'ng-customer' }], properties: ['Functional'] },

  // ── 安全 ──
  { id: 'ng-rel-26', ontologyId: ONTOLOGY_ID, name: 'inspectedAt', description: '安全巡检执行于站场', endpoints: [{ sourceClassId: 'ng-safety-inspection', targetClassId: 'ng-station' }], properties: ['Functional'] },
  { id: 'ng-rel-27', ontologyId: ONTOLOGY_ID, name: 'hazardFoundAt', description: '隐患发现于站场', endpoints: [{ sourceClassId: 'ng-safety-hazard', targetClassId: 'ng-station' }], properties: ['Functional'] },
  { id: 'ng-rel-28', ontologyId: ONTOLOGY_ID, name: 'hazardFromInspection', description: '隐患来源于安全巡检', endpoints: [{ sourceClassId: 'ng-safety-hazard', targetClassId: 'ng-safety-inspection' }], properties: [] },
  { id: 'ng-rel-29', ontologyId: ONTOLOGY_ID, name: 'accidentAt', description: '事故发生地点（站场/管道）', endpoints: [{ sourceClassId: 'ng-accident-event', targetClassId: 'ng-station' }], properties: ['Functional'] },
  { id: 'ng-rel-30', ontologyId: ONTOLOGY_ID, name: 'riskAssesses', description: '风险评估针对站场/管道', endpoints: [{ sourceClassId: 'ng-risk-assessment', targetClassId: 'ng-station' }], properties: ['Functional'] },

  // ── 应急 ──
  { id: 'ng-rel-31', ontologyId: ONTOLOGY_ID, name: 'planForStation', description: '应急预案适用于站场', endpoints: [{ sourceClassId: 'ng-emergency-plan', targetClassId: 'ng-station' }], properties: [] },
  { id: 'ng-rel-32', ontologyId: ONTOLOGY_ID, name: 'supplyAtStation', description: '应急物资存放于站场', endpoints: [{ sourceClassId: 'ng-emergency-supply', targetClassId: 'ng-station' }], properties: ['Functional'] },
  { id: 'ng-rel-33', ontologyId: ONTOLOGY_ID, name: 'drillBasedOnPlan', description: '演练基于应急预案', endpoints: [{ sourceClassId: 'ng-drill-record', targetClassId: 'ng-emergency-plan' }], properties: ['Functional'] },

  // ── 工程 ──
  { id: 'ng-rel-34', ontologyId: ONTOLOGY_ID, name: 'hasDesign', description: '项目包含工程设计', endpoints: [{ sourceClassId: 'ng-project', targetClassId: 'ng-design' }], properties: ['InvFunc'] },
  { id: 'ng-rel-35', ontologyId: ONTOLOGY_ID, name: 'hasConstruction', description: '项目包含施工阶段', endpoints: [{ sourceClassId: 'ng-project', targetClassId: 'ng-construction' }], properties: ['InvFunc'] },
  { id: 'ng-rel-36', ontologyId: ONTOLOGY_ID, name: 'followedBy', description: '施工完成后进行验收', endpoints: [{ sourceClassId: 'ng-construction', targetClassId: 'ng-acceptance' }], properties: ['Functional'] },
  { id: 'ng-rel-37', ontologyId: ONTOLOGY_ID, name: 'acceptsProject', description: '验收属于工程项目', endpoints: [{ sourceClassId: 'ng-acceptance', targetClassId: 'ng-project' }], properties: ['Functional'] },

  // ── 巡检检修 ──
  { id: 'ng-rel-38', ontologyId: ONTOLOGY_ID, name: 'inspectsPipeline', description: '巡检记录针对管道', endpoints: [{ sourceClassId: 'ng-inspection-record', targetClassId: 'ng-pipeline' }], properties: ['Functional'] },
  { id: 'ng-rel-39', ontologyId: ONTOLOGY_ID, name: 'maintainsEquipment', description: '检修记录针对设备', endpoints: [{ sourceClassId: 'ng-maintenance-record', targetClassId: 'ng-equipment' }], properties: ['Functional'] },

  // ── 人员 ──
  { id: 'ng-rel-40', ontologyId: ONTOLOGY_ID, name: 'assignedTo', description: '工单指派给人员', endpoints: [{ sourceClassId: 'ng-work-order', targetClassId: 'ng-personnel' }], properties: ['Functional'] },
  { id: 'ng-rel-41', ontologyId: ONTOLOGY_ID, name: 'worksAt', description: '人员所属组织机构', endpoints: [{ sourceClassId: 'ng-personnel', targetClassId: 'ng-organization' }], properties: ['Functional'] },
  { id: 'ng-rel-42', ontologyId: ONTOLOGY_ID, name: 'hasCertification', description: '人员持有资质证书', endpoints: [{ sourceClassId: 'ng-personnel', targetClassId: 'ng-personnel-certification' }], properties: ['InvFunc'] },
  { id: 'ng-rel-43', ontologyId: ONTOLOGY_ID, name: 'servicesCustomer', description: '客服记录服务于客户', endpoints: [{ sourceClassId: 'ng-customer-service', targetClassId: 'ng-customer' }], properties: ['Functional'] },
  { id: 'ng-rel-44', ontologyId: ONTOLOGY_ID, name: 'auditsOrg', description: '安全审核针对组织机构', endpoints: [{ sourceClassId: 'ng-safety-audit', targetClassId: 'ng-organization' }], properties: ['Functional'] },
  { id: 'ng-rel-45', ontologyId: ONTOLOGY_ID, name: 'managesProject', description: '组织机构管理工程项目', endpoints: [{ sourceClassId: 'ng-organization', targetClassId: 'ng-project' }], properties: [] },

  // ── 增值业务 ──
  { id: 'ng-rel-46', ontologyId: ONTOLOGY_ID, name: 'storeHasProduct', description: '店铺上架商品', endpoints: [{ sourceClassId: 'ng-store', targetClassId: 'ng-product' }], properties: [] },
  { id: 'ng-rel-47', ontologyId: ONTOLOGY_ID, name: 'ordersProduct', description: '商品订单订购商品', endpoints: [{ sourceClassId: 'ng-product-order', targetClassId: 'ng-product' }], properties: ['Functional'] },
  { id: 'ng-rel-48', ontologyId: ONTOLOGY_ID, name: 'orderedBy', description: '商品订单下单客户', endpoints: [{ sourceClassId: 'ng-product-order', targetClassId: 'ng-customer' }], properties: ['Functional'] },
  { id: 'ng-rel-49', ontologyId: ONTOLOGY_ID, name: 'orderFromStore', description: '商品订单产生于店铺', endpoints: [{ sourceClassId: 'ng-product-order', targetClassId: 'ng-store' }], properties: ['Functional'] },

  // ── 新能源 ──
  { id: 'ng-rel-50', ontologyId: ONTOLOGY_ID, name: 'energyLocatedAt', description: '能源项目位于站场', endpoints: [{ sourceClassId: 'ng-energy-project', targetClassId: 'ng-station' }], properties: ['Functional'] },

  // ── 价格 ──
  { id: 'ng-rel-51', ontologyId: ONTOLOGY_ID, name: 'priceForContract', description: '价格记录关联合同', endpoints: [{ sourceClassId: 'ng-price-record', targetClassId: 'ng-sales-contract' }], properties: ['Functional'] },
]

// ============================================================
// Instance 数据 (150+ 个实例)
// ============================================================

const naturalGasInstances: Instance[] = [
  // ═══ 管辖区域 (5) ═══
  { id: 'ng-inst-region-1', ontologyId: ONTOLOGY_ID, classId: 'ng-administrative-region', name: '华北区域', description: '华北天然气销售区域，覆盖京津冀晋蒙，是公司最大销售区域', properties: { '区域编码': 'HB001', '区域类型': '大区' }, relations: [], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-region-2', ontologyId: ONTOLOGY_ID, classId: 'ng-administrative-region', name: '华东区域', description: '华东天然气销售区域，覆盖江浙沪皖，经济发达用气需求旺盛', properties: { '区域编码': 'HD001', '区域类型': '大区' }, relations: [], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-region-3', ontologyId: ONTOLOGY_ID, classId: 'ng-administrative-region', name: '华南区域', description: '华南天然气销售区域，覆盖粤桂琼闽，LNG接收站资源丰富', properties: { '区域编码': 'HN001', '区域类型': '大区' }, relations: [], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-region-4', ontologyId: ONTOLOGY_ID, classId: 'ng-administrative-region', name: '西南区域', description: '西南天然气销售区域，覆盖川渝滇黔，靠近气源地资源优势明显', properties: { '区域编码': 'XN001', '区域类型': '大区' }, relations: [], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-region-5', ontologyId: ONTOLOGY_ID, classId: 'ng-administrative-region', name: '西北区域', description: '西北天然气销售区域，覆盖陕甘宁青新，西气东输重要通道', properties: { '区域编码': 'XB001', '区域类型': '大区' }, relations: [], createdAt: '2025-01-01', updatedAt: '2026-07-03' },

  // ═══ 组织机构 (6) ═══
  { id: 'ng-inst-org-1', ontologyId: ONTOLOGY_ID, classId: 'ng-organization', name: '天然气销售总公司', description: '公司总部，负责整体战略规划、资源协调和重大决策', properties: { '组织机构类型': '公司', '统一社会信用代码': '91110000MA0000001X' }, relations: [{ relationId: 'ng-rel-3', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-org-2', ontologyId: ONTOLOGY_ID, classId: 'ng-organization', name: '华北分公司', description: '负责华北区域的天然气批发和终端销售业务', properties: { '组织机构类型': '分公司', '联系电话': '010-88880001' }, relations: [{ relationId: 'ng-rel-3', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-org-3', ontologyId: ONTOLOGY_ID, classId: 'ng-organization', name: '华东分公司', description: '负责华东区域的天然气批发和终端销售业务', properties: { '组织机构类型': '分公司', '联系电话': '021-66660001' }, relations: [{ relationId: 'ng-rel-3', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-org-4', ontologyId: ONTOLOGY_ID, classId: 'ng-organization', name: '华南分公司', description: '负责华南区域的LNG销售和气电新能源业务', properties: { '组织机构类型': '分公司', '联系电话': '020-33330001' }, relations: [{ relationId: 'ng-rel-3', targetInstanceId: 'ng-inst-region-3' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-org-5', ontologyId: ONTOLOGY_ID, classId: 'ng-organization', name: '生产运行部', description: '负责管网调度、站场运维、计量管理和安全生产', properties: { '组织机构类型': '部门' }, relations: [], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-org-6', ontologyId: ONTOLOGY_ID, classId: 'ng-organization', name: '工程技术中心', description: '负责工程项目管理、技术研发和工程建设', properties: { '组织机构类型': '部门' }, relations: [{ relationId: 'ng-rel-45', targetInstanceId: 'ng-inst-prj-1' }, { relationId: 'ng-rel-45', targetInstanceId: 'ng-inst-prj-2' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 客户 (12) ═══
  { id: 'ng-inst-cust-1', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '中国石化天然气分公司', description: '中石化天然气板块客户，年用气量约50亿方，主要用于化工原料和燃料', properties: { '客户类型': '工业', '客户等级': '战略', '用气性质': '连续', '年用气量': 500000, '联系电话': '010-59990001', '地址': '北京市朝阳区朝阳门北大街22号' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-2', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '华润燃气控股有限公司', description: '全国性城市燃气运营商，拥有200+城市燃气项目，覆盖居民、商业和工业用户', properties: { '客户类型': '工业', '客户等级': '战略', '用气性质': '连续', '年用气量': 300000, '联系电话': '0755-82668888', '地址': '深圳市南山区科苑南路' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-3' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-3', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '新奥能源控股有限公司', description: '大型清洁能源分销商，以天然气分销为核心，覆盖城市燃气、综合能源领域', properties: { '客户类型': '工业', '客户等级': '重点', '用气性质': '连续', '年用气量': 200000, '联系电话': '0316-6078000', '地址': '廊坊市经济技术开发区' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-4', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '中国燃气控股有限公司', description: '国内最大的城市燃气运营商之一，业务覆盖29个省份', properties: { '客户类型': '工业', '客户等级': '重点', '用气性质': '连续', '年用气量': 180000, '联系电话': '0755-25989999', '地址': '深圳市福田区滨河大道' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-3' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-5', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '华能国际电力股份有限公司', description: '大型发电集团，旗下多家燃气电厂使用天然气发电', properties: { '客户类型': '燃气电厂', '客户等级': '战略', '用气性质': '连续', '年用气量': 250000, '联系电话': '010-63228888', '地址': '北京市西城区复兴门内大街' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-6', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '大唐国际发电股份有限公司', description: '大型发电企业，燃气发电装机规模持续扩大', properties: { '客户类型': '燃气电厂', '客户等级': '重点', '用气性质': '连续', '年用气量': 120000, '联系电话': '010-83581114', '地址': '北京市西城区广宁伯街' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-7', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '宝钢股份', description: '大型钢铁企业，使用天然气作为炼钢燃料和还原气', properties: { '客户类型': '工业', '客户等级': '重点', '用气性质': '连续', '年用气量': 80000, '联系电话': '021-26647000', '地址': '上海市宝山区富锦路' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-8', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '万华化学集团', description: '大型化工企业，天然气作为化工原料和燃料使用', properties: { '客户类型': '工业', '客户等级': '重点', '用气性质': '连续', '年用气量': 60000, '联系电话': '0535-3388888', '地址': '烟台市开发区' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-9', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '北京燃气集团', description: '北京市属燃气企业，首都燃气供应主渠道', properties: { '客户类型': '商业', '客户等级': '战略', '用气性质': '季节性', '年用气量': 220000, '联系电话': '010-62095598', '地址': '北京市西城区西直门' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-10', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '上海燃气集团', description: '上海市属燃气企业，服务上海2000万居民和工商业用户', properties: { '客户类型': '商业', '客户等级': '战略', '用气性质': '季节性', '年用气量': 160000, '联系电话': '021-962777', '地址': '上海市黄浦区西藏中路' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-11', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '成都燃气集团', description: '成都城市燃气运营商，覆盖成都市及周边区域', properties: { '客户类型': '商业', '客户等级': '重点', '用气性质': '季节性', '年用气量': 40000, '联系电话': '028-962777', '地址': '成都市武侯区' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-4' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cust-12', ontologyId: ONTOLOGY_ID, classId: 'ng-customer', name: '深圳燃气集团', description: '深圳城市燃气运营商，粤港澳大湾区重要能源供应商', properties: { '客户类型': '商业', '客户等级': '重点', '用气性质': '连续', '年用气量': 50000, '联系电话': '0755-25199999', '地址': '深圳市福田区' }, relations: [{ relationId: 'ng-rel-1', targetInstanceId: 'ng-inst-region-3' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 供应商 (5) ═══
  { id: 'ng-inst-supp-1', ontologyId: ONTOLOGY_ID, classId: 'ng-supplier', name: '中石油天然气销售分公司', description: '中国石油天然气销售业务主体，国内最大天然气供应商，拥有西气东输、中俄东线等主力气源', properties: { '供应商类型': '气田直供', '供应能力': 12000, '联系电话': '010-62095589' }, relations: [{ relationId: 'ng-rel-2', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-supp-2', ontologyId: ONTOLOGY_ID, classId: 'ng-supplier', name: '中海油气电集团', description: '中海油旗下天然气及发电业务平台，拥有多个LNG接收站和海上气田资源', properties: { '供应商类型': 'LNG供应商', '供应能力': 8000, '联系电话': '010-84521114' }, relations: [{ relationId: 'ng-rel-2', targetInstanceId: 'ng-inst-region-3' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-supp-3', ontologyId: ONTOLOGY_ID, classId: 'ng-supplier', name: '中石化天然气分公司', description: '中国石化天然气分公司，拥有川气东送管道和多个页岩气田', properties: { '供应商类型': '气田直供', '供应能力': 6000, '联系电话': '010-59968888' }, relations: [{ relationId: 'ng-rel-2', targetInstanceId: 'ng-inst-region-4' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-supp-4', ontologyId: ONTOLOGY_ID, classId: 'ng-supplier', name: '国家管网集团', description: '国家油气管网运营主体，负责全国天然气主干管网的统一调度和公平开放', properties: { '供应商类型': '管输商', '供应能力': 10000, '联系电话': '010-63507888' }, relations: [{ relationId: 'ng-rel-2', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-supp-5', ontologyId: ONTOLOGY_ID, classId: 'ng-supplier', name: '新奥舟山LNG接收站', description: '新奥能源旗下LNG接收站，年接收能力500万吨，服务华东和长江经济带', properties: { '供应商类型': 'LNG供应商', '供应能力': 1500, '联系电话': '0580-2088888' }, relations: [{ relationId: 'ng-rel-2', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 合同 (6) ═══
  { id: 'ng-inst-ctr-1', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-contract', name: '华润燃气-2026年度供气合同', description: '与华润燃气的年度天然气购销合同，合同量30亿方', properties: { '编号': 'XS-2026-001', '合同金额': 900000, '签订日期': '2025-12-15', '生效日期': '2026-01-01', '截止日期': '2026-12-31', '合同类型': '年度', '履约状态': '正常' }, relations: [{ relationId: 'ng-rel-4', targetInstanceId: 'ng-inst-cust-2' }], createdAt: '2025-12-15', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ctr-2', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-contract', name: '北京燃气-2026采暖季供气合同', description: '与北京燃气的采暖季保供合同，保障首都冬季用气需求', properties: { '编号': 'XS-2026-002', '合同金额': 660000, '签订日期': '2025-10-20', '生效日期': '2025-11-15', '截止日期': '2026-03-15', '合同类型': '短期', '履约状态': '完成' }, relations: [{ relationId: 'ng-rel-4', targetInstanceId: 'ng-inst-cust-9' }], createdAt: '2025-10-20', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ctr-3', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-contract', name: '华能国际-2026年度供气合同', description: '与华能国际的燃气电厂年度供气合同，保障发电用气', properties: { '编号': 'XS-2026-003', '合同金额': 750000, '签订日期': '2025-12-01', '生效日期': '2026-01-01', '截止日期': '2026-12-31', '合同类型': '年度', '履约状态': '正常' }, relations: [{ relationId: 'ng-rel-4', targetInstanceId: 'ng-inst-cust-5' }], createdAt: '2025-12-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ctr-4', ontologyId: ONTOLOGY_ID, classId: 'ng-purchase-contract', name: '中石油-2026年度天然气采购合同', description: '与中石油的年度天然气资源采购合同，采购量80亿方', properties: { '编号': 'CG-2026-001', '合同金额': 1600000, '签订日期': '2025-11-20', '生效日期': '2026-01-01', '截止日期': '2026-12-31', '合同类型': '年度', '履约状态': '正常' }, relations: [{ relationId: 'ng-rel-5', targetInstanceId: 'ng-inst-supp-1' }], createdAt: '2025-11-20', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ctr-5', ontologyId: ONTOLOGY_ID, classId: 'ng-purchase-contract', name: '中海油-LNG年度采购合同', description: '与中海油气电集团的LNG长期采购合同，年采购量300万吨', properties: { '编号': 'CG-2026-002', '合同金额': 900000, '签订日期': '2025-10-01', '生效日期': '2026-01-01', '截止日期': '2026-12-31', '合同类型': '长期', '履约状态': '正常' }, relations: [{ relationId: 'ng-rel-5', targetInstanceId: 'ng-inst-supp-2' }], createdAt: '2025-10-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ctr-6', ontologyId: ONTOLOGY_ID, classId: 'ng-purchase-contract', name: '中石化-川气东送采购合同', description: '与中石化的川气东送管道天然气采购合同', properties: { '编号': 'CG-2026-003', '合同金额': 480000, '签订日期': '2025-12-01', '生效日期': '2026-01-01', '截止日期': '2026-12-31', '合同类型': '年度', '履约状态': '正常' }, relations: [{ relationId: 'ng-rel-5', targetInstanceId: 'ng-inst-supp-3' }], createdAt: '2025-12-01', updatedAt: '2026-07-03' },

  // ═══ 销售订单 (5) ═══
  { id: 'ng-inst-so-1', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-order', name: 'XS-2026-07-001', description: '华润燃气2026年7月销售订单，供气量2.5亿方', properties: { '状态': '已确认', '订单数量': 25000, '单价': 3.0, '总金额': 75000, '交付日期': '2026-07-31' }, relations: [{ relationId: 'ng-rel-6', targetInstanceId: 'ng-inst-ctr-1' }, { relationId: 'ng-rel-10', targetInstanceId: 'ng-inst-plan-3' }], createdAt: '2026-06-25', updatedAt: '2026-07-03' },
  { id: 'ng-inst-so-2', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-order', name: 'XS-2026-07-002', description: '华能国际2026年7月销售订单，发电用气2.1亿方', properties: { '状态': '已确认', '订单数量': 21000, '单价': 2.8, '总金额': 58800, '交付日期': '2026-07-31' }, relations: [{ relationId: 'ng-rel-6', targetInstanceId: 'ng-inst-ctr-3' }, { relationId: 'ng-rel-10', targetInstanceId: 'ng-inst-plan-3' }], createdAt: '2026-06-25', updatedAt: '2026-07-03' },
  { id: 'ng-inst-so-3', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-order', name: 'XS-2026-07-003', description: '北京燃气2026年7月销售订单，调峰用气1.2亿方', properties: { '状态': '已确认', '订单数量': 12000, '单价': 3.2, '总金额': 38400, '交付日期': '2026-07-31' }, relations: [{ relationId: 'ng-rel-6', targetInstanceId: 'ng-inst-ctr-2' }, { relationId: 'ng-rel-10', targetInstanceId: 'ng-inst-plan-3' }], createdAt: '2026-06-25', updatedAt: '2026-07-03' },
  { id: 'ng-inst-so-4', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-order', name: 'XS-2026-08-001', description: '上海燃气2026年8月销售订单，夏季供气1.5亿方', properties: { '状态': '待确认', '订单数量': 15000, '单价': 2.9, '总金额': 43500, '交付日期': '2026-08-31' }, relations: [{ relationId: 'ng-rel-6', targetInstanceId: 'ng-inst-ctr-3' }, { relationId: 'ng-rel-10', targetInstanceId: 'ng-inst-plan-5' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-so-5', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-order', name: 'XS-2026-08-002', description: '新奥能源2026年8月销售订单，供气量1.8亿方', properties: { '状态': '待确认', '订单数量': 18000, '单价': 3.0, '总金额': 54000, '交付日期': '2026-08-31' }, relations: [{ relationId: 'ng-rel-6', targetInstanceId: 'ng-inst-ctr-1' }, { relationId: 'ng-rel-10', targetInstanceId: 'ng-inst-plan-5' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },

  // ═══ 采购订单 (3) ═══
  { id: 'ng-inst-po-1', ontologyId: ONTOLOGY_ID, classId: 'ng-purchase-order', name: 'CG-2026-07-001', description: '中石油2026年7月采购订单，采购量7亿方', properties: { '状态': '已确认', '订单数量': 70000, '单价': 2.0, '总金额': 140000 }, relations: [{ relationId: 'ng-rel-7', targetInstanceId: 'ng-inst-ctr-4' }], createdAt: '2026-06-25', updatedAt: '2026-07-03' },
  { id: 'ng-inst-po-2', ontologyId: ONTOLOGY_ID, classId: 'ng-purchase-order', name: 'CG-2026-07-002', description: '中海油-LNG2026年7月采购订单，采购量25万吨', properties: { '状态': '已确认', '订单数量': 35000, '单价': 1.8, '总金额': 63000 }, relations: [{ relationId: 'ng-rel-7', targetInstanceId: 'ng-inst-ctr-5' }], createdAt: '2026-06-25', updatedAt: '2026-07-03' },
  { id: 'ng-inst-po-3', ontologyId: ONTOLOGY_ID, classId: 'ng-purchase-order', name: 'CG-2026-07-003', description: '中石化2026年7月采购订单，采购量4亿方', properties: { '状态': '已确认', '订单数量': 40000, '单价': 1.9, '总金额': 76000 }, relations: [{ relationId: 'ng-rel-7', targetInstanceId: 'ng-inst-ctr-6' }], createdAt: '2026-06-25', updatedAt: '2026-07-03' },

  // ═══ 计划 (6) ═══
  { id: 'ng-inst-plan-1', ontologyId: ONTOLOGY_ID, classId: 'ng-annual-plan', name: '2026年度天然气销售计划', description: '2026年全年天然气销售总体规划，目标销量500亿方', properties: { '计划类型': '销售计划', '计划气量': 5000000, '计划周期': '2026年度' }, relations: [], createdAt: '2025-11-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-plan-2', ontologyId: ONTOLOGY_ID, classId: 'ng-annual-plan', name: '2026年度天然气采购计划', description: '2026年全年天然气资源采购总体规划，目标采购量520亿方', properties: { '计划类型': '采购计划', '计划气量': 5200000, '计划周期': '2026年度' }, relations: [], createdAt: '2025-11-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-plan-3', ontologyId: ONTOLOGY_ID, classId: 'ng-monthly-plan', name: '2026年7月天然气销售月计划', description: '7月天然气销售月度计划，计划销量43亿方', properties: { '计划类型': '销售计划', '计划气量': 430000, '计划周期': '2026年7月', '实际完成量': 43000, '完成率': 10 }, relations: [{ relationId: 'ng-rel-8', targetInstanceId: 'ng-inst-plan-1' }], createdAt: '2026-06-20', updatedAt: '2026-07-03' },
  { id: 'ng-inst-plan-4', ontologyId: ONTOLOGY_ID, classId: 'ng-monthly-plan', name: '2026年7月天然气采购月计划', description: '7月天然气采购月度计划，计划采购量45亿方', properties: { '计划类型': '采购计划', '计划气量': 450000, '计划周期': '2026年7月', '实际完成量': 45000, '完成率': 10 }, relations: [{ relationId: 'ng-rel-8', targetInstanceId: 'ng-inst-plan-2' }], createdAt: '2026-06-20', updatedAt: '2026-07-03' },
  { id: 'ng-inst-plan-5', ontologyId: ONTOLOGY_ID, classId: 'ng-monthly-plan', name: '2026年8月天然气销售月计划', description: '8月天然气销售月度计划（夏季低谷），计划销量38亿方', properties: { '计划类型': '销售计划', '计划气量': 380000, '计划周期': '2026年8月' }, relations: [{ relationId: 'ng-rel-8', targetInstanceId: 'ng-inst-plan-1' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-plan-6', ontologyId: ONTOLOGY_ID, classId: 'ng-dispatch-plan', name: '2026年7月3日调度计划', description: '7月3日天然气日调度计划，日供气量1.4亿方', properties: { '计划类型': '调峰计划', '计划气量': 14000, '调度周期': '日调度', '调度优先级': '一级保供', '日供气量': 14000 }, relations: [{ relationId: 'ng-rel-11', targetInstanceId: 'ng-inst-plan-3' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },

  // ═══ 结算 (3) ═══
  { id: 'ng-inst-stl-1', ontologyId: ONTOLOGY_ID, classId: 'ng-settlement', name: 'JS-2026-06-001', description: '华润燃气2026年6月天然气销售结算单', properties: { '结算日期': '2026-07-01', '结算类型': '月度结算', '结算周期': '2026年6月', '总金额': 72000, '状态': '已确认' }, relations: [{ relationId: 'ng-rel-12', targetInstanceId: 'ng-inst-so-1' }, { relationId: 'ng-rel-13', targetInstanceId: 'ng-inst-ctr-1' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-stl-2', ontologyId: ONTOLOGY_ID, classId: 'ng-settlement', name: 'JS-2026-06-002', description: '华能国际2026年6月天然气销售结算单', properties: { '结算日期': '2026-07-01', '结算类型': '月度结算', '结算周期': '2026年6月', '总金额': 56000, '状态': '已确认' }, relations: [{ relationId: 'ng-rel-12', targetInstanceId: 'ng-inst-so-2' }, { relationId: 'ng-rel-13', targetInstanceId: 'ng-inst-ctr-3' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-stl-3', ontologyId: ONTOLOGY_ID, classId: 'ng-settlement', name: 'JS-2026-06-003', description: '新奥能源2026年6月天然气销售结算单', properties: { '结算日期': '2026-07-01', '结算类型': '月度结算', '结算周期': '2026年6月', '总金额': 48000, '状态': '已确认' }, relations: [{ relationId: 'ng-rel-13', targetInstanceId: 'ng-inst-ctr-1' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },

  // ═══ 站场 (10) ═══
  { id: 'ng-inst-sta-1', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '唐山LNG接收站', description: '华北地区主力LNG接收站，设计接收能力650万吨/年，配套储罐总容量128万方', properties: { '站场类型': 'LNG接收站', '站场规模': 650, '投产日期': '2013-11-01', '日处理能力': 1800, '地址': '河北省唐山市曹妃甸工业区' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-2', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '江苏LNG接收站', description: '华东地区主力LNG接收站，设计接收能力650万吨/年，服务长三角地区', properties: { '站场类型': 'LNG接收站', '站场规模': 650, '投产日期': '2011-05-01', '日处理能力': 1800, '地址': '江苏省南通市如东县洋口港' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-3', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '深圳LNG接收站', description: '华南地区重点LNG接收站，设计接收能力400万吨/年，服务粤港澳大湾区', properties: { '站场类型': 'LNG接收站', '站场规模': 400, '投产日期': '2018-08-01', '日处理能力': 1100, '地址': '深圳市大鹏新区' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-3' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-4', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '舟山LNG接收站', description: '新奥舟山LNG接收站，设计接收能力500万吨/年，配套储罐96万方', properties: { '站场类型': 'LNG接收站', '站场规模': 500, '投产日期': '2018-10-01', '日处理能力': 1400, '地址': '浙江省舟山市' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-5', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '北京次渠门站', description: '北京市天然气接收门站，负责接收陕京线来气并向城区管网供气', properties: { '站场类型': '门站', '站场规模': 300, '投产日期': '2005-01-01', '日处理能力': 800, '地址': '北京市通州区次渠镇' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-6', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '上海青浦门站', description: '上海市天然气接收门站，负责接收西气东输来气', properties: { '站场类型': '门站', '站场规模': 250, '投产日期': '2004-01-01', '日处理能力': 700, '地址': '上海市青浦区' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-2' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-7', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '成都分输站', description: '西南天然气分输枢纽站，接收川渝气田来气并分输至各城市门站', properties: { '站场类型': '分输站', '站场规模': 200, '投产日期': '2008-06-01', '日处理能力': 550, '地址': '成都市龙泉驿区' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-4' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-8', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '天津储配站', description: '天津市天然气储配站，配套高压球罐和LNG储罐，负责调峰和应急供气', properties: { '站场类型': '储配站', '站场规模': 100, '投产日期': '2010-10-01', '日处理能力': 300, '地址': '天津市滨海新区' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-9', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '广州调压站', description: '广州市天然气调压站，将高压管网压力调节至中压向城区供气', properties: { '站场类型': '调压站', '站场规模': 150, '投产日期': '2012-03-01', '日处理能力': 400, '地址': '广州市番禺区' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-3' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sta-10', ontologyId: ONTOLOGY_ID, classId: 'ng-station', name: '西安CNG加气站', description: '西安市CNG加气母站，为CNG子站和CNG车辆提供压缩天然气加气服务', properties: { '站场类型': '加气站', '站场规模': 10, '投产日期': '2015-05-01', '日处理能力': 30, '地址': '西安市未央区' }, relations: [{ relationId: 'ng-rel-18', targetInstanceId: 'ng-inst-region-5' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 管道 (4) ═══
  { id: 'ng-inst-pipe-1', ontologyId: ONTOLOGY_ID, classId: 'ng-pipeline', name: '陕京管道一线', description: '陕西至北京天然气长输管道，设计输量150亿方/年，是首都天然气供应主动脉', properties: { '管道长度': 850, '管径': 1016, '管道材质': '钢管', '设计压力': 10, '运行压力': 8.5, '输送介质': '天然气', '投产日期': '2005-01-01' }, relations: [{ relationId: 'ng-rel-17', targetInstanceId: 'ng-inst-sta-5' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-pipe-2', ontologyId: ONTOLOGY_ID, classId: 'ng-pipeline', name: '西气东输一线(华东段)', description: '西气东输管道华东段，从靖边压气站至上海白鹤末站', properties: { '管道长度': 1800, '管径': 1016, '管道材质': '钢管', '设计压力': 10, '运行压力': 8.0, '输送介质': '天然气', '投产日期': '2004-10-01' }, relations: [{ relationId: 'ng-rel-17', targetInstanceId: 'ng-inst-sta-6' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-pipe-3', ontologyId: ONTOLOGY_ID, classId: 'ng-pipeline', name: '中俄东线(北段)', description: '中俄东线天然气管道北段，从黑河至北京，设计输量380亿方/年', properties: { '管道长度': 2200, '管径': 1422, '管道材质': '钢管', '设计压力': 12, '运行压力': 10, '输送介质': '天然气', '投产日期': '2019-12-01' }, relations: [{ relationId: 'ng-rel-17', targetInstanceId: 'ng-inst-sta-5' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-pipe-4', ontologyId: ONTOLOGY_ID, classId: 'ng-pipeline', name: '川气东送管道', description: '四川普光至上海的天然气管道，设计输量120亿方/年', properties: { '管道长度': 1700, '管径': 1016, '管道材质': '钢管', '设计压力': 10, '运行压力': 8.5, '输送介质': '天然气', '投产日期': '2010-03-01' }, relations: [{ relationId: 'ng-rel-17', targetInstanceId: 'ng-inst-sta-6' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },

  // ═══ 设备 (3) ═══
  { id: 'ng-inst-equip-1', ontologyId: ONTOLOGY_ID, classId: 'ng-equipment', name: '唐山LNG-1号压缩机', description: '唐山LNG接收站天然气外输压缩机，德国西门子制造，设计排量50万方/小时', properties: { '设备类型': '压缩机', '器具型号': 'STC-SV-500', '生产厂家': '西门子能源', '安装日期': '2013-10-01', '使用年限': 20 }, relations: [{ relationId: 'ng-rel-19', targetInstanceId: 'ng-inst-sta-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-equip-2', ontologyId: ONTOLOGY_ID, classId: 'ng-equipment', name: '北京次渠-1号调压器', description: '北京次渠门站天然气调压器，设计压力10→4MPa', properties: { '设备类型': '调压器', '器具型号': 'RMG-720', '生产厂家': '德国RMG', '安装日期': '2015-06-01', '使用年限': 15 }, relations: [{ relationId: 'ng-rel-19', targetInstanceId: 'ng-inst-sta-5' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-equip-3', ontologyId: ONTOLOGY_ID, classId: 'ng-equipment', name: '上海青浦-1号阀门', description: '西气东输上海末站气动球阀，DN500 Class600', properties: { '设备类型': '阀门', '器具型号': 'Cameron-DN500', '生产厂家': '美国Cameron', '安装日期': '2010-03-01', '使用年限': 25 }, relations: [{ relationId: 'ng-rel-19', targetInstanceId: 'ng-inst-sta-6' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },

  // ═══ 计量器具 (3) ═══
  { id: 'ng-inst-md-1', ontologyId: ONTOLOGY_ID, classId: 'ng-measuring-device', name: '唐山LNG-计量橇A', description: '唐山LNG接收站贸易交接计量橇，超声波流量计，设计流量100万方/小时', properties: { '器具类型': '超声波流量计', '器具型号': 'Daniel-3818', '生产厂家': '艾默生Daniel', '检定日期': '2026-03-15', '下次检定日期': '2027-03-15' }, relations: [{ relationId: 'ng-rel-20', targetInstanceId: 'ng-inst-sta-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-md-2', ontologyId: ONTOLOGY_ID, classId: 'ng-measuring-device', name: '北京次渠-计量撬A', description: '北京次渠门站贸易交接计量撬，涡轮流量计', properties: { '器具类型': '涡轮流量计', '器具型号': 'Elster-Q2000', '生产厂家': '德国Elster', '检定日期': '2026-01-20', '下次检定日期': '2027-01-20' }, relations: [{ relationId: 'ng-rel-20', targetInstanceId: 'ng-inst-sta-5' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-md-3', ontologyId: ONTOLOGY_ID, classId: 'ng-measuring-device', name: '上海青浦-计量撬A', description: '上海青浦末站贸易交接计量撬，气体超声波流量计', properties: { '器具类型': '超声波流量计', '器具型号': 'SICK-FLOWSIC600', '生产厂家': '德国SICK', '检定日期': '2026-04-10', '下次检定日期': '2027-04-10' }, relations: [{ relationId: 'ng-rel-20', targetInstanceId: 'ng-inst-sta-6' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },

  // ═══ 计量记录 (3) ═══
  { id: 'ng-inst-mr-1', ontologyId: ONTOLOGY_ID, classId: 'ng-measurement-record', name: '唐山LNG-20260703-08:00', description: '唐山LNG接收站2026年7月3日8时计量数据，瞬时流量85万方/小时', properties: { '计量值': 85, '计量单位': '万方', '计量时间': '2026-07-03T08:00:00', '计量类型': '贸易交接' }, relations: [{ relationId: 'ng-rel-14', targetInstanceId: 'ng-inst-sta-1' }, { relationId: 'ng-rel-15', targetInstanceId: 'ng-inst-md-1' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },
  { id: 'ng-inst-mr-2', ontologyId: ONTOLOGY_ID, classId: 'ng-measurement-record', name: '北京次渠-20260703-08:00', description: '北京次渠门站2026年7月3日8时计量数据，瞬时流量55万方/小时', properties: { '计量值': 55, '计量单位': '万方', '计量时间': '2026-07-03T08:00:00', '计量类型': '贸易交接' }, relations: [{ relationId: 'ng-rel-14', targetInstanceId: 'ng-inst-sta-5' }, { relationId: 'ng-rel-15', targetInstanceId: 'ng-inst-md-2' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },
  { id: 'ng-inst-mr-3', ontologyId: ONTOLOGY_ID, classId: 'ng-measurement-record', name: '上海青浦-20260703-08:00', description: '上海青浦末站2026年7月3日8时计量数据，瞬时流量42万方/小时', properties: { '计量值': 42, '计量单位': '万方', '计量时间': '2026-07-03T08:00:00', '计量类型': '贸易交接' }, relations: [{ relationId: 'ng-rel-14', targetInstanceId: 'ng-inst-sta-6' }, { relationId: 'ng-rel-15', targetInstanceId: 'ng-inst-md-3' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },

  // ═══ 车辆 (3) ═══
  { id: 'ng-inst-veh-1', ontologyId: ONTOLOGY_ID, classId: 'ng-vehicle', name: '槽车-001', description: 'LNG槽车，东风天龙底盘，罐容52.6方，用于LNG陆路配送', properties: { '车牌号': '冀B88888', '车辆类型': 'LNG槽车', '载重量': 20, '生产厂家': '中集安瑞科' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-veh-2', ontologyId: ONTOLOGY_ID, classId: 'ng-vehicle', name: '罐车-015', description: 'LPG罐车，解放底盘，罐容25方，用于LPG钢瓶充装站到配送点运输', properties: { '车牌号': '苏E66666', '车辆类型': 'LPG罐车', '载重量': 10, '生产厂家': '荆门宏图' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-veh-3', ontologyId: ONTOLOGY_ID, classId: 'ng-vehicle', name: '管束车-008', description: 'CNG管束车，用于CNG子站天然气配送', properties: { '车牌号': '粤B99999', '车辆类型': 'CNG管束车', '载重量': 4, '生产厂家': '中集安瑞科' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 物流运单 (3) ═══
  { id: 'ng-inst-lo-1', ontologyId: ONTOLOGY_ID, classId: 'ng-logistics-order', name: 'YD-20260703-001', description: '唐山LNG接收站至北京次渠LNG配送运单', properties: { '运单号': 'YD-20260703-001', '发货地': '唐山LNG接收站', '收货地': '北京次渠门站', '运输量': 20 }, relations: [{ relationId: 'ng-rel-21', targetInstanceId: 'ng-inst-veh-1' }, { relationId: 'ng-rel-22', targetInstanceId: 'ng-inst-sta-1' }, { relationId: 'ng-rel-23', targetInstanceId: 'ng-inst-cust-9' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },
  { id: 'ng-inst-lo-2', ontologyId: ONTOLOGY_ID, classId: 'ng-logistics-order', name: 'YD-20260703-002', description: '舟山LNG接收站至上海青浦LNG配送运单', properties: { '运单号': 'YD-20260703-002', '发货地': '舟山LNG接收站', '收货地': '上海青浦门站', '运输量': 20 }, relations: [{ relationId: 'ng-rel-21', targetInstanceId: 'ng-inst-veh-1' }, { relationId: 'ng-rel-22', targetInstanceId: 'ng-inst-sta-4' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },
  { id: 'ng-inst-lo-3', ontologyId: ONTOLOGY_ID, classId: 'ng-logistics-order', name: 'YD-20260703-003', description: '深圳LNG接收站至广州调压站LNG配送运单', properties: { '运单号': 'YD-20260703-003', '发货地': '深圳LNG接收站', '收货地': '广州调压站', '运输量': 18 }, relations: [{ relationId: 'ng-rel-21', targetInstanceId: 'ng-inst-veh-3' }, { relationId: 'ng-rel-22', targetInstanceId: 'ng-inst-sta-3' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },

  // ═══ 库存 (2) ═══
  { id: 'ng-inst-ir-1', ontologyId: ONTOLOGY_ID, classId: 'ng-inventory-record', name: '唐山LNG-20260703-入库', description: '唐山LNG接收站7月3日LNG入库记录，接卸一船LNG约15万吨', properties: { '出入库类型': '入库', '出入库数量': 15, '出入库日期': '2026-07-03', '库存余量': 45 }, relations: [{ relationId: 'ng-rel-24', targetInstanceId: 'ng-inst-sta-1' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ir-2', ontologyId: ONTOLOGY_ID, classId: 'ng-inventory-record', name: '江苏LNG-20260703-出库', description: '江苏LNG接收站7月3日LNG出库记录，气化外输天然气约5000万方', properties: { '出入库类型': '出库', '出入库数量': 5000, '出入库日期': '2026-07-03', '库存余量': 38 }, relations: [{ relationId: 'ng-rel-24', targetInstanceId: 'ng-inst-sta-2' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },

  // ═══ 安全巡检 (2) ═══
  { id: 'ng-inst-si-1', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-inspection', name: '唐山LNG-20260703-日常巡检', description: '唐山LNG接收站7月3日安全日常巡检，检查内容涵盖储罐区、工艺区、公用工程区', properties: { '巡检时间': '2026-07-03', '巡检类型': '日常', '巡检结果': '正常' }, relations: [{ relationId: 'ng-rel-26', targetInstanceId: 'ng-inst-sta-1' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },
  { id: 'ng-inst-si-2', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-inspection', name: '北京次渠-20260702-月度巡检', description: '北京次渠门站7月安全月度巡检，重点检查调压设备、安全阀和消防设施', properties: { '巡检时间': '2026-07-02', '巡检类型': '专项', '巡检结果': '需整改' }, relations: [{ relationId: 'ng-rel-26', targetInstanceId: 'ng-inst-sta-5' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },

  // ═══ 隐患 (3) ═══
  { id: 'ng-inst-hz-1', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-hazard', name: 'YH-2026-001', description: '北京次渠门站1号调压器下游安全阀校验过期，需立即送检', properties: { '隐患等级': '较大', '隐患类型': '设备设施', '隐患来源': '巡检', '整改状态': '整改中', '整改期限': '2026-07-10' }, relations: [{ relationId: 'ng-rel-27', targetInstanceId: 'ng-inst-sta-5' }, { relationId: 'ng-rel-28', targetInstanceId: 'ng-inst-si-2' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },
  { id: 'ng-inst-hz-2', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-hazard', name: 'YH-2026-002', description: '唐山LNG接收站储罐区静电接地线连接松动', properties: { '隐患等级': '一般', '隐患类型': '设备设施', '隐患来源': '巡检', '整改状态': '已完成', '整改期限': '2026-07-03' }, relations: [{ relationId: 'ng-rel-27', targetInstanceId: 'ng-inst-sta-1' }, { relationId: 'ng-rel-28', targetInstanceId: 'ng-inst-si-1' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-hz-3', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-hazard', name: 'YH-2026-003', description: '上海青浦门站部分灭火器压力不足，需更换', properties: { '隐患等级': '一般', '隐患类型': '安全管理', '隐患来源': '检查', '整改状态': '待整改', '整改期限': '2026-07-05' }, relations: [{ relationId: 'ng-rel-27', targetInstanceId: 'ng-inst-sta-6' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },

  // ═══ 应急预案 (2) ═══
  { id: 'ng-inst-ep-1', ontologyId: ONTOLOGY_ID, classId: 'ng-emergency-plan', name: '唐山LNG接收站天然气泄漏事故应急预案', description: '针对LNG接收站储罐区、工艺区发生天然气泄漏的应急处置预案', properties: { '预案等级': '综合', '适用场景': 'LNG泄漏事故', '预案版本': 'V3.2' }, relations: [{ relationId: 'ng-rel-31', targetInstanceId: 'ng-inst-sta-1' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ep-2', ontologyId: ONTOLOGY_ID, classId: 'ng-emergency-plan', name: '管道第三方施工破坏应急抢修预案', description: '针对长输和城市高压管道第三方施工破坏的应急抢修处置预案', properties: { '预案等级': '专项', '适用场景': '管道第三方破坏', '预案版本': 'V2.0' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 应急物资 (2) ═══
  { id: 'ng-inst-es-1', ontologyId: ONTOLOGY_ID, classId: 'ng-emergency-supply', name: '唐山LNG-应急物资库', description: '唐山LNG接收站应急物资储备清单：防化服20套、正压呼吸器10台、可燃气体检测仪15台等', properties: { '物资类别': '防护/检测/堵漏', '库存数量': 45, '存放位置': '唐山LNG接收站应急物资库' }, relations: [{ relationId: 'ng-rel-32', targetInstanceId: 'ng-inst-sta-1' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-es-2', ontologyId: ONTOLOGY_ID, classId: 'ng-emergency-supply', name: '北京次渠-应急物资库', description: '北京次渠门站应急物资：灭火器50具、堵漏工具组2套、防爆工具1套', properties: { '物资类别': '消防/堵漏', '库存数量': 53, '存放位置': '北京次渠门站应急器材库' }, relations: [{ relationId: 'ng-rel-32', targetInstanceId: 'ng-inst-sta-5' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 演练 (2) ═══
  { id: 'ng-inst-dr-1', ontologyId: ONTOLOGY_ID, classId: 'ng-drill-record', name: '唐山LNG-2026Q2泄漏应急演练', description: '2026年第2季度唐山LNG接收站泄漏事故桌面推演+实战演练，参演50人', properties: { '演练类型': '综合', '演练日期': '2026-06-15', '参演人数': 50, '演练评价': '优秀' }, relations: [{ relationId: 'ng-rel-33', targetInstanceId: 'ng-inst-ep-1' }], createdAt: '2026-06-15', updatedAt: '2026-07-03' },
  { id: 'ng-inst-dr-2', ontologyId: ONTOLOGY_ID, classId: 'ng-drill-record', name: '北京次渠-2026Q2管道抢修桌面演练', description: '2026年第2季度北京管道第三方破坏抢修桌面演练，参演30人', properties: { '演练类型': '桌面', '演练日期': '2026-06-20', '参演人数': 30, '演练评价': '良好' }, relations: [{ relationId: 'ng-rel-33', targetInstanceId: 'ng-inst-ep-2' }], createdAt: '2026-06-20', updatedAt: '2026-07-03' },

  // ═══ 工程项目 (3) ═══
  { id: 'ng-inst-prj-1', ontologyId: ONTOLOGY_ID, classId: 'ng-project', name: '唐山LNG接收站三期扩建工程', description: '唐山LNG接收站三期扩建，新增2座20万方LNG储罐及配套气化设施，投产后接收能力扩至1000万吨/年', properties: { '项目类型': '改扩建', '项目预算': 150000, '开始日期': '2025-03-01', '结束日期': '2027-06-30', '完成进度': 45 }, relations: [], createdAt: '2025-03-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-prj-2', ontologyId: ONTOLOGY_ID, classId: 'ng-project', name: '京津冀高压管网环线工程', description: '建设京津冀地区高压管网环线，连接唐山LNG接收站、天津储配站和北京次渠门站', properties: { '项目类型': '新建', '项目预算': 80000, '开始日期': '2026-01-01', '结束日期': '2028-12-31', '完成进度': 18 }, relations: [], createdAt: '2026-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-prj-3', ontologyId: ONTOLOGY_ID, classId: 'ng-energy-project', name: '江苏LNG冷能利用项目', description: '利用江苏LNG接收站气化冷能建设分布式能源站和冷库，实现能源梯级利用', properties: { '项目类型': '新建', '能源类型': '分布式能源', '装机容量': 50, '项目预算': 30000 }, relations: [{ relationId: 'ng-rel-50', targetInstanceId: 'ng-inst-sta-2' }], createdAt: '2026-03-01', updatedAt: '2026-07-03' },

  // ═══ 工程设计 (2) ═══
  { id: 'ng-inst-ds-1', ontologyId: ONTOLOGY_ID, classId: 'ng-design', name: '唐山LNG三期-初步设计', description: '唐山LNG接收站三期扩建工程初步设计文件', properties: { '设计阶段': '初设', '设计单位': '中国石油工程建设有限公司' }, relations: [{ relationId: 'ng-rel-34', targetInstanceId: 'ng-inst-prj-1' }], createdAt: '2025-08-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ds-2', ontologyId: ONTOLOGY_ID, classId: 'ng-design', name: '京津冀环线-施工图设计', description: '京津冀高压管网环线工程施工图设计文件', properties: { '设计阶段': '施工图', '设计单位': '中国市政工程华北设计院' }, relations: [{ relationId: 'ng-rel-34', targetInstanceId: 'ng-inst-prj-2' }], createdAt: '2026-04-01', updatedAt: '2026-07-03' },

  // ═══ 施工 (2) ═══
  { id: 'ng-inst-cs-1', ontologyId: ONTOLOGY_ID, classId: 'ng-construction', name: '唐山LNG三期-储罐施工', description: '唐山LNG接收站三期20万方储罐主体施工', properties: { '施工单位': '中国化学工程第十三建设有限公司', '施工类型': '站场建设', '开始日期': '2026-01-01', '结束日期': '2027-03-31', '完成进度': 40 }, relations: [{ relationId: 'ng-rel-35', targetInstanceId: 'ng-inst-prj-1' }], createdAt: '2026-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cs-2', ontologyId: ONTOLOGY_ID, classId: 'ng-construction', name: '京津冀环线-管道敷设1标段', description: '京津冀高压管网环线工程第1标段管道敷设施工', properties: { '施工单位': '中石油管道局', '施工类型': '管道敷设', '开始日期': '2026-04-01', '完成进度': 15 }, relations: [{ relationId: 'ng-rel-35', targetInstanceId: 'ng-inst-prj-2' }], createdAt: '2026-04-01', updatedAt: '2026-07-03' },

  // ═══ 验收 (1) ═══
  { id: 'ng-inst-ac-1', ontologyId: ONTOLOGY_ID, classId: 'ng-acceptance', name: '唐山LNG三期-储罐基础中间验收', description: '唐山LNG三期扩建工程储罐基础工程中间验收', properties: { '验收日期': '2026-06-15', '验收结果': '合格', '验收类型': '中间验收' }, relations: [{ relationId: 'ng-rel-36', targetInstanceId: 'ng-inst-cs-1' }, { relationId: 'ng-rel-37', targetInstanceId: 'ng-inst-prj-1' }], createdAt: '2026-06-15', updatedAt: '2026-07-03' },

  // ═══ 商品与店铺 (4) ═══
  { id: 'ng-inst-store-1', ontologyId: ONTOLOGY_ID, classId: 'ng-store', name: '北京朝阳燃气具专卖店', description: '北京朝阳区燃气具销售服务门店，为客户提供燃气灶、热水器销售和安装服务', properties: { '联系电话': '010-88889999', '地址': '北京市朝阳区望京街道' }, relations: [{ relationId: 'ng-rel-46', targetInstanceId: 'ng-inst-prd-1' }, { relationId: 'ng-rel-46', targetInstanceId: 'ng-inst-prd-2' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-store-2', ontologyId: ONTOLOGY_ID, classId: 'ng-store', name: '上海浦东燃气服务大厅', description: '上海浦东新区燃气具展示销售和客服大厅', properties: { '联系电话': '021-66668888', '地址': '上海市浦东新区张扬路' }, relations: [{ relationId: 'ng-rel-46', targetInstanceId: 'ng-inst-prd-1' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-prd-1', ontologyId: ONTOLOGY_ID, classId: 'ng-product', name: '老板牌燃气灶JZT-9B32', description: '嵌入式燃气灶，一级能效，热负荷4.5kW，钢化玻璃面板', properties: { '商品分类': '灶具', '商品价格': 2499, '规格型号': 'JZT-9B32' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-prd-2', ontologyId: ONTOLOGY_ID, classId: 'ng-product', name: '万和燃气热水器JSQ25-13L', description: '强排式燃气热水器，13升/分钟，智能恒温，二级能效', properties: { '商品分类': '热水器', '商品价格': 1899, '规格型号': 'JSQ25-13L' }, relations: [], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 商品订单 (2) ═══
  { id: 'ng-inst-pdo-1', ontologyId: ONTOLOGY_ID, classId: 'ng-product-order', name: 'SPDD-20260701-001', description: '客户购买燃气灶和热水器的增值业务订单，含送货安装服务', properties: { '状态': '已完成', '订单金额': 4398, '支付方式': '微信' }, relations: [{ relationId: 'ng-rel-47', targetInstanceId: 'ng-inst-prd-1' }, { relationId: 'ng-rel-47', targetInstanceId: 'ng-inst-prd-2' }, { relationId: 'ng-rel-48', targetInstanceId: 'ng-inst-cust-9' }, { relationId: 'ng-rel-49', targetInstanceId: 'ng-inst-store-1' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-pdo-2', ontologyId: ONTOLOGY_ID, classId: 'ng-product-order', name: 'SPDD-20260702-001', description: '上海客户购买燃气灶的增值业务订单', properties: { '状态': '处理中', '订单金额': 2499, '支付方式': '支付宝' }, relations: [{ relationId: 'ng-rel-47', targetInstanceId: 'ng-inst-prd-1' }, { relationId: 'ng-rel-48', targetInstanceId: 'ng-inst-cust-10' }, { relationId: 'ng-rel-49', targetInstanceId: 'ng-inst-store-2' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },

  // ═══ 人员 (5) ═══
  { id: 'ng-inst-per-1', ontologyId: ONTOLOGY_ID, classId: 'ng-personnel', name: '张建国', description: '天然气销售总公司总经理，全面负责公司战略规划和运营管理', properties: { '联系电话': '13901000001', '岗位': '总经理', '入职日期': '2010-03-01' }, relations: [{ relationId: 'ng-rel-41', targetInstanceId: 'ng-inst-org-1' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-per-2', ontologyId: ONTOLOGY_ID, classId: 'ng-personnel', name: '李明辉', description: '生产运行部调度主管，负责天然气日调度计划和应急调度指挥', properties: { '联系电话': '13901000002', '岗位': '调度主管', '入职日期': '2012-07-01' }, relations: [{ relationId: 'ng-rel-41', targetInstanceId: 'ng-inst-org-5' }], createdAt: '2025-01-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-per-3', ontologyId: ONTOLOGY_ID, classId: 'ng-personnel', name: '王永强', description: '唐山LNG接收站站长，负责接收站生产运行和安全管理', properties: { '联系电话': '13901000003', '岗位': '站长', '入职日期': '2013-01-01' }, relations: [{ relationId: 'ng-rel-41', targetInstanceId: 'ng-inst-org-5' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-per-4', ontologyId: ONTOLOGY_ID, classId: 'ng-personnel', name: '赵志强', description: '华东分公司市场营销经理，负责华东区域天然气销售和客户关系管理', properties: { '联系电话': '13901000004', '岗位': '市场营销经理', '入职日期': '2015-04-01' }, relations: [{ relationId: 'ng-rel-41', targetInstanceId: 'ng-inst-org-3' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-per-5', ontologyId: ONTOLOGY_ID, classId: 'ng-personnel', name: '陈文斌', description: '工程技术中心高级工程师，负责LNG接收站工艺设计和项目管理', properties: { '联系电话': '13901000005', '岗位': '高级工程师', '入职日期': '2014-09-01' }, relations: [{ relationId: 'ng-rel-41', targetInstanceId: 'ng-inst-org-6' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 人员资质 (2) ═══
  { id: 'ng-inst-pc-1', ontologyId: ONTOLOGY_ID, classId: 'ng-personnel-certification', name: '王永强-特种设备安全管理A证', description: '特种设备安全管理人员资格证书', properties: { '证书类型': '特种设备操作', '证书编号': 'TS-A-2020-001234', '有效期至': '2027-12-31' }, relations: [{ relationId: 'ng-rel-42', targetInstanceId: 'ng-inst-per-3' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-pc-2', ontologyId: ONTOLOGY_ID, classId: 'ng-personnel-certification', name: '陈文斌-注册化工工程师', description: '注册化工工程师执业资格证书', properties: { '证书类型': '职业资格', '证书编号': 'HG-2015-008888', '有效期至': '2028-06-30' }, relations: [{ relationId: 'ng-rel-42', targetInstanceId: 'ng-inst-per-5' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 工单 (3) ═══
  { id: 'ng-inst-wo-1', ontologyId: ONTOLOGY_ID, classId: 'ng-work-order', name: 'GD-20260703-001', description: '北京次渠门站1号调压器安全阀送检工单', properties: { '工单类型': '维修', '指派人': '王永强', '状态': '处理中' }, relations: [{ relationId: 'ng-rel-40', targetInstanceId: 'ng-inst-per-3' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },
  { id: 'ng-inst-wo-2', ontologyId: ONTOLOGY_ID, classId: 'ng-work-order', name: 'GD-20260702-001', description: '唐山LNG接收站月度安检抄表工单', properties: { '工单类型': '抄表', '指派人': '李明辉', '完成时间': '2026-07-02T17:00:00', '状态': '已完成' }, relations: [{ relationId: 'ng-rel-40', targetInstanceId: 'ng-inst-per-2' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },
  { id: 'ng-inst-wo-3', ontologyId: ONTOLOGY_ID, classId: 'ng-work-order', name: 'GD-20260701-001', description: '上海青浦门站灭火器更换工单', properties: { '工单类型': '维修', '指派人': '赵志强', '状态': '待处理' }, relations: [{ relationId: 'ng-rel-40', targetInstanceId: 'ng-inst-per-4' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },

  // ═══ 客服记录 (2) ═══
  { id: 'ng-inst-csr-1', ontologyId: ONTOLOGY_ID, classId: 'ng-customer-service', name: 'KF-20260702-001', description: '北京朝阳区居民投诉家中燃气表读数异常，要求上门核查', properties: { '客服类型': '投诉', '处理状态': '处理中', '投诉内容': '燃气表读数异常' }, relations: [{ relationId: 'ng-rel-43', targetInstanceId: 'ng-inst-cust-9' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },
  { id: 'ng-inst-csr-2', ontologyId: ONTOLOGY_ID, classId: 'ng-customer-service', name: 'KF-20260703-001', description: '华润燃气咨询8月供气计划安排', properties: { '客服类型': '咨询', '处理状态': '已完成', '投诉内容': '' }, relations: [{ relationId: 'ng-rel-43', targetInstanceId: 'ng-inst-cust-2' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },

  // ═══ 燃气表 (2) ═══
  { id: 'ng-inst-gm-1', ontologyId: ONTOLOGY_ID, classId: 'ng-gas-meter', name: '北京燃气集团-17890001表', description: '北京朝阳区某居民用户燃气表，G2.5型膜式燃气表', properties: { '器具类型': '膜式燃气表', '检定日期': '2025-03-15', '下次检定日期': '2035-03-15', '器具型号': 'G2.5' }, relations: [{ relationId: 'ng-rel-16', targetInstanceId: 'ng-inst-cust-9' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-gm-2', ontologyId: ONTOLOGY_ID, classId: 'ng-gas-meter', name: '上海燃气集团-23560002表', description: '上海浦东某商业用户燃气表，G16型腰轮流量计', properties: { '器具类型': '腰轮流量计', '检定日期': '2025-06-20', '下次检定日期': '2028-06-20', '器具型号': 'G16' }, relations: [{ relationId: 'ng-rel-16', targetInstanceId: 'ng-inst-cust-10' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },

  // ═══ 季度计划 (3) ═══
  { id: 'ng-inst-qp-1', ontologyId: ONTOLOGY_ID, classId: 'ng-quarterly-plan', name: '2026Q1天然气销售季度计划', description: '2026年第一季度(1-3月)天然气销售计划，计划销量130亿方', properties: { '计划类型': '销售计划', '计划气量': 1300000, '计划周期': '2026年Q1', '本年累计完成量': 1250000, '累计完成率': 96 }, relations: [{ relationId: 'ng-rel-9', targetInstanceId: 'ng-inst-plan-1' }], createdAt: '2025-12-15', updatedAt: '2026-07-03' },
  { id: 'ng-inst-qp-2', ontologyId: ONTOLOGY_ID, classId: 'ng-quarterly-plan', name: '2026Q2天然气销售季度计划', description: '2026年第二季度(4-6月)天然气销售计划，计划销量115亿方', properties: { '计划类型': '销售计划', '计划气量': 1150000, '计划周期': '2026年Q2', '本年累计完成量': 480000, '累计完成率': 42 }, relations: [{ relationId: 'ng-rel-9', targetInstanceId: 'ng-inst-plan-1' }], createdAt: '2026-03-15', updatedAt: '2026-07-03' },
  { id: 'ng-inst-qp-3', ontologyId: ONTOLOGY_ID, classId: 'ng-quarterly-plan', name: '2026Q2天然气采购季度计划', description: '2026年第二季度天然气资源采购计划，计划采购量118亿方', properties: { '计划类型': '采购计划', '计划气量': 1180000, '计划周期': '2026年Q2', '本年累计完成量': 500000, '累计完成率': 42 }, relations: [{ relationId: 'ng-rel-9', targetInstanceId: 'ng-inst-plan-2' }], createdAt: '2026-03-15', updatedAt: '2026-07-03' },

  // ═══ 价格记录 (2) ═══
  { id: 'ng-inst-pr-1', ontologyId: ONTOLOGY_ID, classId: 'ng-price-record', name: '华北区域-2026年7月管道气价格', description: '2026年7月华北区域管道天然气居民用气价格2.8元/方、工业用气3.2元/方', properties: { '价格类型': '销售价', '适用区域': '华北', '单价': 3.0, '计价单位': '元/方', '生效日期': '2026-07-01' }, relations: [{ relationId: 'ng-rel-51', targetInstanceId: 'ng-inst-ctr-1' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-pr-2', ontologyId: ONTOLOGY_ID, classId: 'ng-price-record', name: '华东区域-LNG价格指数(202607)', description: '华东区域2026年7月LNG现货价格指数，到岸价约3600元/吨', properties: { '价格类型': '采购指导价', '适用区域': '华东', '单价': 3600, '计价单位': '元/吨', '生效日期': '2026-07-01' }, relations: [{ relationId: 'ng-rel-51', targetInstanceId: 'ng-inst-ctr-5' }], createdAt: '2026-07-01', updatedAt: '2026-07-03' },

  // ═══ 检修记录 (3) ═══
  { id: 'ng-inst-mr-4', ontologyId: ONTOLOGY_ID, classId: 'ng-maintenance-record', name: '唐山LNG-1号压缩机-2026Q2检修', description: '唐山LNG接收站1号压缩机2026Q2季度检修，更换润滑油、过滤器，检测轴承间隙', properties: { '检修类型': '季度检修', '检修日期': '2026-06-10', '检修结果': '正常', '下次检修日期': '2026-09-10' }, relations: [{ relationId: 'ng-rel-39', targetInstanceId: 'ng-inst-equip-1' }, { relationId: 'ng-rel-40', targetInstanceId: 'ng-inst-per-3' }], createdAt: '2026-06-10', updatedAt: '2026-07-03' },
  { id: 'ng-inst-mr-5', ontologyId: ONTOLOGY_ID, classId: 'ng-maintenance-record', name: '北京次渠-1号调压器-故障检修', description: '北京次渠门站1号调压器运行压力波动异常，检修发现阀芯磨损，更换阀芯组件后恢复正常', properties: { '检修类型': '故障检修', '检修日期': '2026-07-02', '检修结果': '已修复', '故障原因': '阀芯磨损' }, relations: [{ relationId: 'ng-rel-39', targetInstanceId: 'ng-inst-equip-2' }, { relationId: 'ng-rel-40', targetInstanceId: 'ng-inst-per-3' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },
  { id: 'ng-inst-mr-6', ontologyId: ONTOLOGY_ID, classId: 'ng-maintenance-record', name: '上海青浦-1号阀门-年度检修', description: '上海青浦末站DN500球阀年度检修，检查密封性能，加注密封脂，测试开关力矩', properties: { '检修类型': '年度检修', '检修日期': '2026-05-15', '检修结果': '正常', '下次检修日期': '2027-05-15' }, relations: [{ relationId: 'ng-rel-39', targetInstanceId: 'ng-inst-equip-3' }], createdAt: '2026-05-15', updatedAt: '2026-07-03' },

  // ═══ 事故事件 (3) ═══
  { id: 'ng-inst-ae-1', ontologyId: ONTOLOGY_ID, classId: 'ng-accident-event', name: '唐山LNG-20260415-管道轻微泄漏', description: '2026年4月15日唐山LNG接收站工艺区一法兰垫片老化导致微量天然气泄漏，现场人员发现后立即启动场站级应急响应，抢修完成耗时2小时', properties: { '事故等级': '一般', '事故类型': '泄漏', '发生时间': '2026-04-15T10:30:00', '处理状态': '已关闭', '影响范围': '工艺区局部', '直接损失': 5 }, relations: [{ relationId: 'ng-rel-29', targetInstanceId: 'ng-inst-sta-1' }, { relationId: 'ng-rel-28', targetInstanceId: 'ng-inst-hz-2' }, { relationId: 'ng-rel-31', targetInstanceId: 'ng-inst-ep-1' }], createdAt: '2026-04-15', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ae-2', ontologyId: ONTOLOGY_ID, classId: 'ng-accident-event', name: '北京次渠-20260120-调压器失效', description: '2026年1月20日北京次渠门站1号调压器突发失效导致下游压力骤降，触发备用调压器自动切换，未影响正常供气', properties: { '事故等级': '一般', '事故类型': '设备失效', '发生时间': '2026-01-20T14:15:00', '处理状态': '已关闭', '影响范围': '次渠站内', '直接损失': 3 }, relations: [{ relationId: 'ng-rel-29', targetInstanceId: 'ng-inst-sta-5' }, { relationId: 'ng-rel-39', targetInstanceId: 'ng-inst-equip-2' }], createdAt: '2026-01-20', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ae-3', ontologyId: ONTOLOGY_ID, classId: 'ng-accident-event', name: '陕京管道-20260308-第三方施工损伤', description: '2026年3月8日陕京管道一线K850处遭遇第三方机械施工导致管道防腐层破损，巡线人员发现后及时制止并组织修复', properties: { '事故等级': '一般', '事故类型': '第三方破坏', '发生时间': '2026-03-08T09:00:00', '处理状态': '已关闭', '影响范围': '陕京管道K850', '直接损失': 8 }, relations: [{ relationId: 'ng-rel-38', targetInstanceId: 'ng-inst-pipe-1' }, { relationId: 'ng-rel-30', targetInstanceId: 'ng-inst-sta-5' }, { relationId: 'ng-rel-33', targetInstanceId: 'ng-inst-dr-1' }], createdAt: '2026-03-08', updatedAt: '2026-07-03' },

  // ═══ 管道巡检记录 (2) ═══
  { id: 'ng-inst-ir-3', ontologyId: ONTOLOGY_ID, classId: 'ng-inspection-record', name: '陕京管道-20260703-日常巡线', description: '陕京管道一线日常巡线检查：检查管道标志桩、阴保测试桩、管道沿线占压情况', properties: { '巡检时间': '2026-07-03', '巡检类型': '日常', '巡检结果': '正常', '巡检里程': 85 }, relations: [{ relationId: 'ng-rel-38', targetInstanceId: 'ng-inst-pipe-1' }], createdAt: '2026-07-03', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ir-4', ontologyId: ONTOLOGY_ID, classId: 'ng-inspection-record', name: '西气东输华东段-20260702-月度巡线', description: '西气东输华东段月度管道巡线，重点检查穿跨越段、高后果区和地质灾害易发点', properties: { '巡检时间': '2026-07-02', '巡检类型': '月度', '巡检结果': '正常', '巡检里程': 180 }, relations: [{ relationId: 'ng-rel-38', targetInstanceId: 'ng-inst-pipe-2' }], createdAt: '2026-07-02', updatedAt: '2026-07-03' },

  // ═══ 风险评估 (2) ═══
  { id: 'ng-inst-ra-1', ontologyId: ONTOLOGY_ID, classId: 'ng-risk-assessment', name: '唐山LNG-2026Q2重大危险源评估', description: '唐山LNG接收站2026年Q2重大危险源风险评估：储罐区天然气泄漏风险评为中等，已制定防控措施', properties: { '评估类型': '重大危险源评估', '评估日期': '2026-06-01', '风险等级': '中等', '评估结论': '需重点监控' }, relations: [{ relationId: 'ng-rel-30', targetInstanceId: 'ng-inst-sta-1' }, { relationId: 'ng-rel-31', targetInstanceId: 'ng-inst-ep-1' }], createdAt: '2026-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-ra-2', ontologyId: ONTOLOGY_ID, classId: 'ng-risk-assessment', name: '陕京管道K850-第三方施工风险评估', description: '陕京管道一线K850处第三方施工风险评估：该段管道穿越规划道路施工区，管道受机械损伤风险评定为较高', properties: { '评估类型': '专项风险评估', '评估日期': '2026-03-05', '风险等级': '较高', '评估结论': '需采取防护措施' }, relations: [{ relationId: 'ng-rel-30', targetInstanceId: 'ng-inst-sta-5' }, { relationId: 'ng-rel-28', targetInstanceId: 'ng-inst-hz-1' }], createdAt: '2026-03-05', updatedAt: '2026-07-03' },

  // ═══ 安全审核 (2) ═══
  { id: 'ng-inst-sa-1', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-audit', name: '2026年天然气销售总公司HSE体系审核', description: '2026年度公司HSE管理体系内部审核，覆盖总部及下属5家分公司', properties: { '审核类型': '内审', '审核日期': '2026-05-15', '审核结果': '基本符合', '整改项数': 12 }, relations: [{ relationId: 'ng-rel-44', targetInstanceId: 'ng-inst-org-1' }], createdAt: '2026-05-15', updatedAt: '2026-07-03' },
  { id: 'ng-inst-sa-2', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-audit', name: '华北分公司-2026Q2安全生产检查', description: '华北分公司2026年第二季度安全生产检查，复查Q1检查发现问题整改情况', properties: { '审核类型': '专项检查', '审核日期': '2026-06-20', '审核结果': '合格', '整改项数': 3 }, relations: [{ relationId: 'ng-rel-44', targetInstanceId: 'ng-inst-org-2' }], createdAt: '2026-06-20', updatedAt: '2026-07-03' },

  // ═══ 钢瓶 (2) ═══
  { id: 'ng-inst-cyl-1', ontologyId: ONTOLOGY_ID, classId: 'ng-cylinder', name: 'LP-2026-001', description: 'LPG钢瓶，50kg规格(YSP-118)，用于商业用户液化石油气供应', properties: { '钢瓶类型': 'YSP-118', '制造日期': '2024-06-01', '容积': 118, '设计压力': 2.1, '检验日期': '2026-03-01', '下次检验日期': '2028-03-01', '状态': '正常' }, relations: [{ relationId: 'ng-rel-25', targetInstanceId: 'ng-inst-cust-1' }], createdAt: '2025-06-01', updatedAt: '2026-07-03' },
  { id: 'ng-inst-cyl-2', ontologyId: ONTOLOGY_ID, classId: 'ng-cylinder', name: 'LP-2026-002', description: 'LPG钢瓶，15kg规格(YSP-35.5)，用于居民用户液化石油气供应', properties: { '钢瓶类型': 'YSP-35.5', '制造日期': '2025-09-01', '容积': 35.5, '设计压力': 2.1, '检验日期': '2026-05-01', '下次检验日期': '2028-05-01', '状态': '正常' }, relations: [{ relationId: 'ng-rel-25', targetInstanceId: 'ng-inst-cust-9' }], createdAt: '2026-01-01', updatedAt: '2026-07-03' },
]

// ============================================================
// ActionType 数据 (12 个)
// ============================================================

const naturalGasActionTypes: ActionType[] = [
  {
    id: 'ng-at-1', ontologyId: ONTOLOGY_ID, classId: 'ng-sales-contract',
    name: '签订销售合同', description: '与客户签订天然气销售合同，包括合同评审、条款协商和签约流程',
    status: 'active',
    params: [
      { name: 'customerId', type: 'text', required: true, description: '客户ID' },
      { name: 'contractType', type: 'text', required: true, description: '合同类型：年度/短期/现货' },
      { name: 'annualVolume', type: 'decimal', required: true, description: '年度合同气量（万方）' },
      { name: 'unitPrice', type: 'decimal', required: true, description: '天然气单价（元/方）' },
    ],
    scriptBody: 'execute signSalesContract --customer-id=${customerId} --type=${contractType} --volume=${annualVolume} --price=${unitPrice}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-2', ontologyId: ONTOLOGY_ID, classId: 'ng-plan',
    name: '编制月度计划', description: '根据年度计划和实际供需情况，编制月度天然气购销计划',
    status: 'active',
    params: [
      { name: 'month', type: 'text', required: true, description: '计划月份：YYYY-MM' },
      { name: 'planType', type: 'text', required: true, description: '计划类型：销售/采购' },
      { name: 'plannedVolume', type: 'decimal', required: true, description: '计划气量（万方）' },
    ],
    scriptBody: 'execute createMonthlyPlan --month=${month} --type=${planType} --volume=${plannedVolume}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-3', ontologyId: ONTOLOGY_ID, classId: 'ng-settlement',
    name: '执行月度结算', description: '根据计量数据和合同价格执行月度天然气购销结算',
    status: 'active',
    params: [
      { name: 'orderId', type: 'text', required: true, description: '销售订单ID' },
      { name: 'settlementPeriod', type: 'text', required: true, description: '结算周期' },
      { name: 'measuredVolume', type: 'decimal', required: true, description: '实际计量气量（万方）' },
    ],
    scriptBody: 'execute monthlySettlement --order-id=${orderId} --period=${settlementPeriod} --volume=${measuredVolume}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-4', ontologyId: ONTOLOGY_ID, classId: 'ng-measurement-record',
    name: '采集计量数据', description: '从各计量点采集计量仪表的瞬时流量、累计气量、温度和压力数据',
    status: 'active',
    params: [
      { name: 'deviceId', type: 'text', required: true, description: '计量器具ID' },
      { name: 'stationId', type: 'text', required: true, description: '所属站场ID' },
      { name: 'collectionTime', type: 'datetime', required: true, description: '采集时间' },
    ],
    scriptBody: 'execute collectMeasurement --device-id=${deviceId} --station-id=${stationId} --time=${collectionTime}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-5', ontologyId: ONTOLOGY_ID, classId: 'ng-work-order',
    name: '创建维修工单', description: '根据巡检发现的隐患或设备故障创建维修工单，指派执行人员',
    status: 'active',
    params: [
      { name: 'equipmentId', type: 'text', required: true, description: '故障设备ID' },
      { name: 'faultDescription', type: 'text', required: true, description: '故障描述' },
      { name: 'assignedPersonnel', type: 'text', required: true, description: '指派人' },
      { name: 'priority', type: 'text', required: false, description: '优先级：紧急/普通/低', defaultValue: '普通' },
    ],
    scriptBody: 'execute createWorkOrder --equipment-id=${equipmentId} --fault=${faultDescription} --assignee=${assignedPersonnel} --priority=${priority}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-6', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-inspection',
    name: '执行安全巡检', description: '对站场、管道和设备进行定期安全巡检，记录巡检结果和发现的问题',
    status: 'active',
    params: [
      { name: 'stationId', type: 'text', required: true, description: '巡检站场ID' },
      { name: 'inspectionType', type: 'text', required: true, description: '巡检类型：日常/专项/月度' },
      { name: 'inspectorId', type: 'text', required: true, description: '巡检人员' },
    ],
    scriptBody: 'execute safetyInspection --station-id=${stationId} --type=${inspectionType} --inspector=${inspectorId}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-7', ontologyId: ONTOLOGY_ID, classId: 'ng-safety-hazard',
    name: '上报安全隐患', description: '登记上报安全检查中发现的安全隐患，确定隐患等级和整改要求',
    status: 'active',
    params: [
      { name: 'hazardType', type: 'text', required: true, description: '隐患类型' },
      { name: 'hazardLevel', type: 'text', required: true, description: '隐患等级：一般/较大/重大' },
      { name: 'description', type: 'text', required: true, description: '隐患描述' },
      { name: 'rectificationDeadline', type: 'date', required: true, description: '整改期限' },
    ],
    scriptBody: 'execute reportHazard --type=${hazardType} --level=${hazardLevel} --desc=${description} --deadline=${rectificationDeadline}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-8', ontologyId: ONTOLOGY_ID, classId: 'ng-project',
    name: '启动工程项目', description: '启动新建、改扩建或技改工程项目，完成立项审批和资源配置',
    status: 'active',
    params: [
      { name: 'projectName', type: 'text', required: true, description: '项目名称' },
      { name: 'projectType', type: 'text', required: true, description: '项目类型：新建/改扩建/技改' },
      { name: 'budget', type: 'decimal', required: true, description: '项目预算（万元）' },
      { name: 'startDate', type: 'date', required: true, description: '开工日期' },
    ],
    scriptBody: 'execute startProject --name=${projectName} --type=${projectType} --budget=${budget} --startDate=${startDate}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-9', ontologyId: ONTOLOGY_ID, classId: 'ng-emergency-plan',
    name: '启动应急预案', description: '在发生突发事件时启动相应的应急预案，组织应急响应和资源调度',
    status: 'active',
    params: [
      { name: 'planId', type: 'text', required: true, description: '应急预案ID' },
      { name: 'incidentType', type: 'text', required: true, description: '事件类型' },
      { name: 'severity', type: 'text', required: true, description: '严重程度：I级/II级/III级' },
    ],
    scriptBody: 'execute activateEmergencyPlan --plan-id=${planId} --incident=${incidentType} --severity=${severity}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-10', ontologyId: ONTOLOGY_ID, classId: 'ng-logistics-order',
    name: '创建物流运单', description: '为LNG/LPG运输创建物流运单，安排车辆、司机和配送路线',
    status: 'active',
    params: [
      { name: 'vehicleId', type: 'text', required: true, description: '车辆ID' },
      { name: 'originStation', type: 'text', required: true, description: '发货站场ID' },
      { name: 'destination', type: 'text', required: true, description: '收货方/目的地' },
      { name: 'volume', type: 'decimal', required: true, description: '运输量（吨）' },
    ],
    scriptBody: 'execute createLogisticsOrder --vehicle=${vehicleId} --from=${originStation} --to=${destination} --volume=${volume}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-11', ontologyId: ONTOLOGY_ID, classId: 'ng-drill-record',
    name: '组织应急演练', description: '根据应急预案组织应急演练，包括桌面推演和实战演练',
    status: 'active',
    params: [
      { name: 'planId', type: 'text', required: true, description: '对应应急预案ID' },
      { name: 'drillType', type: 'text', required: true, description: '演练类型：桌面/实战/综合' },
      { name: 'expectedParticipants', type: 'integer', required: false, description: '预计参演人数' },
    ],
    scriptBody: 'execute organizeDrill --plan-id=${planId} --type=${drillType} --participants=${expectedParticipants}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
  {
    id: 'ng-at-12', ontologyId: ONTOLOGY_ID, classId: 'ng-risk-assessment',
    name: '开展风险评估', description: '对站场、管道或作业活动进行安全风险评估，制定风险管控措施',
    status: 'active',
    params: [
      { name: 'targetId', type: 'text', required: true, description: '评估对象ID（站场/管道）' },
      { name: 'riskType', type: 'text', required: true, description: '风险类型' },
      { name: 'assessmentMethod', type: 'text', required: false, description: '评估方法：LEC/HAZOP/SCL', defaultValue: 'LEC' },
    ],
    scriptBody: 'execute riskAssessment --target-id=${targetId} --type=${riskType} --method=${assessmentMethod}',
    createdAt: '2026-06-01', updatedAt: '2026-07-03',
  },
]

// ============================================================
// InferenceRule 数据 (10 条)
// ============================================================

const naturalGasInferenceRules: InferenceRule[] = [
  {
    id: 'ng-ir-1', ontologyId: ONTOLOGY_ID, name: '合同金额超限审批', description: '销售合同金额超过5000万元时，自动标记为需总部审批',
    classId: 'ng-sales-contract',
    variables: [
      { id: 'v-ng-contract', name: 'contract', classId: 'ng-sales-contract' },
    ],
    conditions: [
      { id: 'ng-irc-1', variableId: 'v-ng-contract', propertyId: 'ng-prop-23', operator: 'gt', value: '5000' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-1', variableId: 'v-ng-contract', type: 'setProperty', propertyId: 'ng-prop-4', value: '待总部审批' },
    ],
  },
  {
    id: 'ng-ir-2', ontologyId: ONTOLOGY_ID, name: '重大隐患立即响应', description: '隐患等级为"重大"或"较大"时，自动标记为需立即处理并创建工单',
    classId: 'ng-safety-hazard',
    variables: [
      { id: 'v-ng-hazard', name: 'hazard', classId: 'ng-safety-hazard' },
    ],
    conditions: [
      { id: 'ng-irc-2', variableId: 'v-ng-hazard', propertyId: 'ng-prop-81', operator: 'contains', value: '大' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-2', variableId: 'v-ng-hazard', type: 'setProperty', propertyId: 'ng-prop-84', value: '需立即处理' },
    ],
  },
  {
    id: 'ng-ir-3', ontologyId: ONTOLOGY_ID, name: '履约异常预警', description: '合同履约状态为"违约"时，自动标记相关客户为风险客户',
    classId: 'ng-sales-contract',
    variables: [
      { id: 'v-ng-contract', name: 'contract', classId: 'ng-sales-contract' },
      { id: 'v-ng-customer', name: 'customer', classId: 'ng-customer' },
    ],
    conditions: [
      { id: 'ng-irc-3', variableId: 'v-ng-contract', propertyId: 'ng-prop-28', operator: 'eq', value: '违约' },
    ],
    relationConditions: [
      { id: 'ng-rrc-1', sourceVariableId: 'v-ng-contract', targetVariableId: 'v-ng-customer', relationId: 'ng-rel-4' },
    ],
    conclusions: [
      { id: 'ng-ire-3', variableId: 'v-ng-customer', type: 'setProperty', propertyId: 'ng-prop-18', value: '风险' },
    ],
  },
  {
    id: 'ng-ir-4', ontologyId: ONTOLOGY_ID, name: '计量异常告警', description: '计量数据与计划偏差超过20%时，标记为计量异常',
    classId: 'ng-measurement-record',
    variables: [
      { id: 'v-ng-measure', name: 'measure', classId: 'ng-measurement-record' },
    ],
    conditions: [
      { id: 'ng-irc-4', variableId: 'v-ng-measure', propertyId: 'ng-prop-41', operator: 'gt', value: '120' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-4', variableId: 'v-ng-measure', type: 'setProperty', propertyId: 'ng-prop-44', value: '异常告警' },
    ],
  },
  {
    id: 'ng-ir-5', ontologyId: ONTOLOGY_ID, name: '逾期未整改升级', description: '隐患超过整改期限仍未完成整改，自动升级隐患等级',
    classId: 'ng-safety-hazard',
    variables: [
      { id: 'v-ng-hazard', name: 'hazard', classId: 'ng-safety-hazard' },
    ],
    conditions: [
      { id: 'ng-irc-5', variableId: 'v-ng-hazard', propertyId: 'ng-prop-84', operator: 'contains', value: '未完成' },
      { id: 'ng-irc-6', variableId: 'v-ng-hazard', propertyId: 'ng-prop-85', operator: 'lt', value: '2026-07-03' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-5', variableId: 'v-ng-hazard', type: 'setProperty', propertyId: 'ng-prop-81', value: '重大' },
    ],
  },
  {
    id: 'ng-ir-6', ontologyId: ONTOLOGY_ID, name: '设备超期服役告警', description: '设备运行年限超过设计使用年限80%时，标记为需重点关注',
    classId: 'ng-equipment',
    variables: [
      { id: 'v-ng-equip', name: 'equipment', classId: 'ng-equipment' },
    ],
    conditions: [
      { id: 'ng-irc-7', variableId: 'v-ng-equip', propertyId: 'ng-prop-62', operator: 'gte', value: '16' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-6', variableId: 'v-ng-equip', type: 'classify', targetClassId: 'ng-maintenance-record', value: '超期服役关注' },
    ],
  },
  {
    id: 'ng-ir-7', ontologyId: ONTOLOGY_ID, name: '钢瓶超期未检', description: '钢瓶下次检验日期已过期，自动标记为停用待检',
    classId: 'ng-cylinder',
    variables: [
      { id: 'v-ng-cyl', name: 'cylinder', classId: 'ng-cylinder' },
    ],
    conditions: [
      { id: 'ng-irc-8', variableId: 'v-ng-cyl', propertyId: 'ng-prop-77', operator: 'lt', value: '2026-07-03' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-7', variableId: 'v-ng-cyl', type: 'setProperty', propertyId: 'ng-prop-75', value: '停用待检' },
    ],
  },
  {
    id: 'ng-ir-8', ontologyId: ONTOLOGY_ID, name: '冬季保供预警', description: '11月至次年3月采暖季期间，日调度计划自动标记为保供模式',
    classId: 'ng-dispatch-plan',
    variables: [
      { id: 'v-ng-dispatch', name: 'dispatch', classId: 'ng-dispatch-plan' },
    ],
    conditions: [
      { id: 'ng-irc-9', variableId: 'v-ng-dispatch', propertyId: 'ng-prop-144', operator: 'contains', value: '调度' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-8', variableId: 'v-ng-dispatch', type: 'setProperty', propertyId: 'ng-prop-145', value: '采暖季保供' },
    ],
  },
  {
    id: 'ng-ir-9', ontologyId: ONTOLOGY_ID, name: '项目进度滞后预警', description: '项目完成进度低于计划进度80%时，自动标记为进度滞后',
    classId: 'ng-project',
    variables: [
      { id: 'v-ng-project', name: 'project', classId: 'ng-project' },
    ],
    conditions: [
      { id: 'ng-irc-10', variableId: 'v-ng-project', propertyId: 'ng-prop-109', operator: 'lt', value: '30' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-9', variableId: 'v-ng-project', type: 'setProperty', propertyId: 'ng-prop-105', value: '进度滞后' },
    ],
  },
  {
    id: 'ng-ir-10', ontologyId: ONTOLOGY_ID, name: '审核不符合项追踪', description: '安全审核发现不符合项超过5项时，判定为需专项整改',
    classId: 'ng-safety-audit',
    variables: [
      { id: 'v-ng-audit', name: 'audit', classId: 'ng-safety-audit' },
    ],
    conditions: [
      { id: 'ng-irc-11', variableId: 'v-ng-audit', propertyId: 'ng-prop-141', operator: 'gte', value: '5' },
    ],
    relationConditions: [],
    conclusions: [
      { id: 'ng-ire-10', variableId: 'v-ng-audit', type: 'setProperty', propertyId: 'ng-prop-140', value: '需专项整改' },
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

const enrichedClasses = naturalGasClassesRaw.map(enrichClass)

export function getNaturalGasOntology(): Ontology {
  return naturalGasOntology
}

export function getNaturalGasClasses(): OntologyClass[] {
  return enrichedClasses
}

export function getNaturalGasRelations(): Relation[] {
  return naturalGasRelations.map((r) => ({
    inverseRelationId: undefined,
    domainClassIds: [],
    rangeClassIds: [],
    ...r,
  }))
}

export function getNaturalGasProperties(): Property[] {
  return naturalGasProperties
}

export function getNaturalGasInstances(): Instance[] {
  return naturalGasInstances
}

export function getNaturalGasActionTypes(): ActionType[] {
  return naturalGasActionTypes
}

export function getNaturalGasInferenceRules(): InferenceRule[] {
  return naturalGasInferenceRules
}

// ============================================================
// 图状态预计算
// ============================================================

const NODE_WIDTH = 160
const NODE_HEIGHT = 44

function computeNaturalGasGraphState(): GraphState {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', ranksep: 80, nodesep: 60 })
  g.setDefaultEdgeLabel(() => ({}))

  enrichedClasses.forEach((c) => g.setNode(c.id, { width: NODE_WIDTH, height: NODE_HEIGHT }))
  naturalGasRelations.forEach((r) => g.setEdge(r.endpoints[0].sourceClassId, r.endpoints[0].targetClassId))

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
  const simLinks = naturalGasRelations.map((r) => ({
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
  naturalGasRelations.forEach((r) => {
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

export function getNaturalGasGraphState(): GraphState {
  if (!graphStateCache) {
    graphStateCache = computeNaturalGasGraphState()
  }
  return graphStateCache
}
