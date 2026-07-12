// === 核心实体 ===

export interface Ontology {
  id: string
  name: string
  description: string
  version: string
  status: 'draft' | 'published' | 'archived'
  icon?: string
  color?: string
  guide: string
  categories: CategoryDef[]
  classCount?: number
  relationCount?: number
  propertyCount?: number
  createdAt: string
  updatedAt: string
}

export interface CategoryDef {
  name: string
  label: string
  color: string
}

export interface OntologyClass {
  id: string
  ontologyId: string
  name: string
  label?: string
  description: string
  icon: string
  iconColor: string
  properties: string[]
  parentClassId?: string
  isDeprecated: boolean
  borderStyle?: 'solid' | 'dashed'
  versionInfo?: string
  seeAlso?: string
  disjointClassIds: string[]
  equivalentClassIds: string[]
  disjointUnionOf: string[]
  hasKey: string[]
  createdAt: string
  updatedAt: string
}

export interface EndpointRestriction {
  id: string
  type: RestrictionType
  cardinality?: number       // 基数（minCardinality / maxCardinality / exactCardinality）
  value?: string             // 固定值（hasValue）
}

export interface RelationEndpoint {
  sourceClassId: string
  targetClassId: string
  restrictions?: EndpointRestriction[]
}

export interface Relation {
  id: string
  ontologyId: string
  name: string
  description: string
  cardinality?: string
  endpoints: RelationEndpoint[]
  properties: RelationProperty[]
  inverseRelationId?: string
  domainClassIds: string[]
  rangeClassIds: string[]
}

export type RelationProperty = 'Functional' | 'InvFunc' | 'Transitive' | 'Symmetric' | 'Asymmetric' | 'Reflexive'

// === 类级约束（Class Restrictions） ===

export type RestrictionType =
  | 'someValuesFrom'     // ∃ — 至少关联一个指定类型的实例
  | 'allValuesFrom'      // ∀ — 关联的实例必须都是指定类型
  | 'minCardinality'     // ≥ — 关联的实例至少 N 个
  | 'maxCardinality'     // ≤ — 关联的实例最多 N 个
  | 'exactCardinality'   // = — 关联的实例恰好 N 个
  | 'hasValue'           // ∋ — 关联的实例必须包含指定值

export const RESTRICTION_TYPE_LABELS: Record<RestrictionType, string> = {
  someValuesFrom: '存在性 (some)',
  allValuesFrom: '全称性 (only)',
  minCardinality: '最少基数 (min)',
  maxCardinality: '最多基数 (max)',
  exactCardinality: '精确基数 (exactly)',
  hasValue: '固定值 (has)',
}


// === 决策规则（Decision Rules） ===

export type RuleOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'notContains' | 'between'

export const RULE_OPERATOR_LABELS: Record<RuleOperator, string> = {
  eq: '等于',
  neq: '不等于',
  gt: '大于',
  gte: '大于等于',
  lt: '小于',
  lte: '小于等于',
  contains: '包含',
  notContains: '不包含',
  between: '介于',
}

export interface PropertyConstraint {
  minLength?: number
  maxLength?: number
  pattern?: string
  minValue?: number
  maxValue?: number
  enumValues?: string[]
  minDate?: string
  maxDate?: string
}

// === 属性类绑定 ===

export interface PropertyClassBinding {
  classId: string
  required: boolean
  defaultValue?: string
  constraints?: PropertyConstraint
}

export interface Property {
  id: string
  ontologyId: string
  name: string
  description: string
  dataType: DataType
  bindings: PropertyClassBinding[]
}

export type DataType =
  | 'text'       // 文本 (xsd:string)
  | 'integer'    // 整数 (xsd:integer)
  | 'decimal'    // 小数 (xsd:decimal)
  | 'boolean'    // 布尔 (xsd:boolean)
  | 'date'       // 日期 (xsd:date)
  | 'datetime'   // 日期时间 (xsd:dateTime)

export const DATA_TYPE_LABELS: Record<DataType, string> = {
  text: '文本',
  integer: '整数',
  decimal: '小数',
  boolean: '布尔',
  date: '日期',
  datetime: '日期时间',
}

export interface Instance {
  id: string
  ontologyId: string
  classId: string
  name: string
  description: string
  properties: Record<string, unknown>
  relations: InstanceRelation[]
  status?: string
  createdAt: string
  updatedAt: string
}

export interface InstanceRelation {
  relationId: string
  targetInstanceId: string
}

// === 图状态持久化 ===

export interface GraphState {
  /** 节点位置（层级布局），key 为 classId */
  layered: Record<string, { x: number; y: number }>
  /** 节点位置（力导向布局），key 为 classId */
  force: Record<string, { x: number; y: number }>
  /** 边 Handle，key 为 edgeId */
  edgeHandles: Record<string, { sourceHandle: string; targetHandle: string }>
  /** 边 label 位置偏移，key 为 edgeId，值 0~1 */
  labelOffsets: Record<string, number>
  /** 视图控制面板设置 */
  viewSettings?: {
    layout?: 'force' | 'layered'
    layoutSpacing?: number
    showEdgeLabels?: boolean
    showGrid?: boolean
    showMiniMap?: boolean
    edgeShape?: 'bezier' | 'smoothstep' | 'straight'
  }
}

// === Phase 2 实体 ===

export interface ActionType {
  id: string
  ontologyId: string
  classId: string
  name: string
  description: string
  status: 'active' | 'inactive'
  params: ActionParam[]
  scriptBody?: string
  createdAt: string
  updatedAt: string
}

export interface ActionParam {
  name: string
  type: DataType
  required: boolean
  description?: string
  defaultValue?: unknown
}

export interface Topology {
  id: string
  ontologyId: string
  name: string
  description: string
  icon: string
  color: string
  classIds: string[]
  instanceIds: string[]
  createdAt: string
  updatedAt: string
}

export interface PageConfig {
  id: string
  ontologyId: string
  topologyId: string
  name: string
  description: string
  isDefault: boolean
  isFavorited: boolean
  layoutConfig: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

// === 筛选与视图状态 ===

export interface InstanceFilter {
  search: string
  classIds: string[]
  status: 'all' | 'active' | 'archived'
  labelThreshold: number
  forceLinkDistance: number
  forceRepulsion: number
}

// === 推理规则（Inference Rules / SWRL） ===

export interface RuleVariable {
  id: string
  name: string        // 变量名，如 "spec", "project"
  classId: string     // 绑定的类
}

export interface InferenceCondition {
  id: string
  variableId: string  // 引用哪个变量
  propertyId: string
  operator: RuleOperator
  value: string
  value2?: string
}

export interface RelationCondition {
  id: string
  sourceVariableId: string
  targetVariableId: string
  relationId: string
}

export interface InferenceConclusion {
  id: string
  variableId: string  // 结论作用于哪个变量
  type: 'classify' | 'setProperty'
  targetClassId?: string
  propertyId?: string
  value: string
}

export interface InferenceRule {
  id: string
  ontologyId: string
  name: string
  description: string
  classId: string
  variables: RuleVariable[]
  conditions: InferenceCondition[]
  relationConditions?: RelationCondition[]
  conclusions: InferenceConclusion[]
}