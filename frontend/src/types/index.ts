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
  isAbstract: boolean
  isDeprecated: boolean
  borderStyle?: 'solid' | 'dashed'
  versionInfo?: string
  seeAlso?: string
  createdAt: string
  updatedAt: string
}

export interface Relation {
  id: string
  ontologyId: string
  name: string
  description: string
  sourceClassId: string
  targetClassId: string
  cardinality: Cardinality
  properties: RelationProperty[]
}

export type Cardinality = '1:1' | '1:N' | 'N:1' | 'N:N'
export type RelationProperty = 'Functional' | 'InvFunc' | 'Transitive' | 'Symmetric' | 'Asymmetric' | 'Reflexive'

export interface Property {
  id: string
  ontologyId: string
  classId: string
  name: string
  description: string
  dataType: DataType
  required: boolean
  defaultValue?: string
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
  status: 'active' | 'archived'
  properties: Record<string, unknown>
  relations: InstanceRelation[]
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
  rules: ActionRule[]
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

export interface ActionRule {
  type: string
  config: Record<string, unknown>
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