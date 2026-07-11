import { create } from 'zustand'
import type { Ontology, OntologyClass, Relation, Property, Instance, InstanceFilter, GraphState, InferenceRule, ActionType } from '@/types'
import { mockOntologies, getMockClasses, getMockRelations, getMockProperties, getMockInstances, getMockInferenceRules, getMockActionTypes } from '@/lib/mock-data'
import * as api from '@/lib/api'

const GRAPH_STATE_KEY = 'ontology-graph-state'
const USER_DATA_KEY = 'ontology-user-data'

function loadGraphState(): Record<string, GraphState> {
  try {
    const raw = localStorage.getItem(GRAPH_STATE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveGraphState(state: Record<string, GraphState>) {
  try {
    localStorage.setItem(GRAPH_STATE_KEY, JSON.stringify(state))
  } catch { /* ignore */ }
}

interface UserData {
  classes: OntologyClass[]
  relations: Relation[]
  properties: Property[]
  inferenceRules: InferenceRule[]
  actionTypes: ActionType[]
  instances: Instance[]
}

function saveOntologyData(ontologyId: string, data: Partial<UserData>) {
  const all = loadUserData()
  const current = all[ontologyId] || { classes: [], relations: [], properties: [], instances: [] }
  all[ontologyId] = { ...current, ...data }
  localStorage.setItem(USER_DATA_KEY, JSON.stringify(all))
}

function loadUserData(): Record<string, UserData> {
  try {
    const raw = localStorage.getItem(USER_DATA_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

interface OntologyStore {
  // 数据
  ontologies: Ontology[]
  currentOntologyId: string | null
  classes: OntologyClass[]
  relations: Relation[]
  properties: Property[]
  instances: Instance[]
  inferenceRules: InferenceRule[]
  actionTypes: ActionType[]

  // 选择态
  selectedClassId: string | null
  selectedInstanceId: string | null

  // 视图态
  classGraphLayout: 'force' | 'layered'
  layoutDirection: 'TB' | 'LR'
  classGraphExploreMode: boolean
  setClassGraphExploreMode: (mode: boolean) => void
  classSearchQuery: string
  classViewMode: 'list' | 'graph'
  setClassViewMode: (mode: 'list' | 'graph') => void
  classShowEdgeLabels: boolean
  setClassShowEdgeLabels: (v: boolean) => void
  classShowGrid: boolean
  setClassShowGrid: (v: boolean) => void
  classShowMiniMap: boolean
  setClassShowMiniMap: (v: boolean) => void
  classEdgeShape: 'bezier' | 'smoothstep' | 'straight'
  setClassEdgeShape: (v: 'bezier' | 'smoothstep' | 'straight') => void
  instanceSearchQuery: string
  instanceSearchOpen: boolean
  setInstanceSearchOpen: (open: boolean) => void
  instanceCreateDialogOpen: boolean
  instanceViewMode: 'list' | 'graph'
  instanceClassFilter: string
  relationSearchQuery: string
  relationClassFilter: string
  relationCreateDialogOpen: boolean
  propertySearchQuery: string
  propertyClassFilter: string
  propertyCreateDialogOpen: boolean
  actionTypeCreateDialogOpen: boolean
  inferenceRuleCreateDialogOpen: boolean
  layoutSpacing: number
  instanceFilters: InstanceFilter
  graphState: Record<string, GraphState>
  pendingNodePositions: Record<string, { x: number; y: number }> | null
  pendingEdgeHandles: Record<string, { sourceHandle: string; targetHandle: string }> | null
  pendingLabelOffsets: Record<string, number> | null
  isDirty: boolean
  setDirty: (dirty: boolean) => void

  // 推理状态
  reasoningReasoner: string
  setReasoningReasoner: (reasoner: string) => void
  reasoningTrigger: number
  triggerReasoning: () => void
  reasoningRunning: boolean
  setReasoningRunning: (running: boolean) => void
  validationTrigger: number
  triggerValidation: () => void
  dataLoading: boolean

  // API 操作
  loadOntologies: () => Promise<void>
  selectOntologyFromApi: (slug: string) => Promise<void>
  syncToAPI: () => Promise<void>

  // Actions
  selectOntology: (id: string) => void
  setClassGraphLayout: (layout: 'force' | 'layered') => void
  setLayoutDirection: (dir: 'TB' | 'LR') => void
  setLayoutSpacing: (spacing: number) => void
  setClassSearchQuery: (query: string) => void
  setInstanceSearchQuery: (query: string) => void
  setInstanceCreateDialogOpen: (open: boolean) => void
  setInstanceViewMode: (mode: 'list' | 'graph') => void
  setInstanceClassFilter: (classId: string) => void
  setRelationSearchQuery: (query: string) => void
  setRelationCreateDialogOpen: (open: boolean) => void
  setPropertySearchQuery: (query: string) => void
  setPropertyCreateDialogOpen: (open: boolean) => void
  setActionTypeCreateDialogOpen: (open: boolean) => void
  setInferenceRuleCreateDialogOpen: (open: boolean) => void
  setInstanceFilters: (filters: Partial<InstanceFilter>) => void
  selectClass: (id: string | null) => void
  selectInstance: (id: string | null) => void
  addClass: (data: Omit<OntologyClass, 'id' | 'createdAt' | 'updatedAt'>) => void
  updateClass: (id: string, data: Partial<Omit<OntologyClass, 'id' | 'createdAt' | 'updatedAt'>>) => void
  deleteClass: (id: string) => void
  addProperty: (data: Omit<Property, 'id'>) => string
  updateProperty: (id: string, data: Partial<Omit<Property, 'id'>>) => void
  deleteProperty: (id: string) => void
  updateGraphState: (ontologyId: string, state: Partial<GraphState>) => void
  setPendingNodePositions: (positions: Record<string, { x: number; y: number }> | null) => void
  setPendingEdgeHandles: (handles: Record<string, { sourceHandle: string; targetHandle: string }> | null) => void
  setPendingLabelOffsets: (offsets: Record<string, number> | null) => void
  saveGraphLayout: (ontologyId: string) => void
  addRelation: (data: Omit<Relation, 'id'>) => string
  updateRelation: (id: string, data: Partial<Omit<Relation, 'id'>>) => void
  deleteRelation: (id: string) => void
  addInferenceRule: (data: Omit<InferenceRule, 'id'>) => string
  updateInferenceRule: (id: string, data: Partial<Omit<InferenceRule, 'id'>>) => void
  deleteInferenceRule: (id: string) => void
  addActionType: (data: Omit<ActionType, 'id' | 'createdAt' | 'updatedAt'>) => string
  updateActionType: (id: string, data: Partial<Omit<ActionType, 'id' | 'createdAt' | 'updatedAt'>>) => void
  deleteActionType: (id: string) => void
  addInstance: (data: Omit<Instance, 'id' | 'createdAt' | 'updatedAt'>) => string
  updateInstance: (id: string, data: Partial<Omit<Instance, 'id' | 'createdAt' | 'updatedAt'>>) => void
  deleteInstance: (id: string) => void
  saveOntology: (ontologyId: string) => void
}

const defaultFilters: InstanceFilter = {
  search: '',
  classIds: [],
  status: 'all',
  labelThreshold: 20,
  forceLinkDistance: 200,
  forceRepulsion: -600,
}

export const useOntologyStore = create<OntologyStore>((set, get) => ({
  ontologies: mockOntologies,
  currentOntologyId: null,
  classes: [],
  relations: [],
  properties: [],
  instances: [],
  inferenceRules: [],
  actionTypes: [],

  selectedClassId: null,
  selectedInstanceId: null,

  classGraphLayout: 'layered',
  layoutDirection: 'TB' as 'TB' | 'LR',
  classGraphExploreMode: true,
  classSearchQuery: '',
  classViewMode: 'graph',
  setClassViewMode: (mode) => set({ classViewMode: mode }),
  classShowEdgeLabels: false,
  setClassShowEdgeLabels: (v) => set({ classShowEdgeLabels: v, isDirty: true }),
  classShowGrid: true,
  setClassShowGrid: (v) => set({ classShowGrid: v, isDirty: true }),
  classShowMiniMap: true,
  setClassShowMiniMap: (v) => set({ classShowMiniMap: v, isDirty: true }),
  classEdgeShape: 'bezier',
  setClassEdgeShape: (v) => set({ classEdgeShape: v, isDirty: true }),
  instanceSearchQuery: '',
  instanceSearchOpen: false,
  setInstanceSearchOpen: (open) => set({ instanceSearchOpen: open }),
  instanceCreateDialogOpen: false,
  instanceViewMode: 'list' as 'list' | 'graph',
  instanceClassFilter: 'all',
  relationSearchQuery: '',
  relationClassFilter: 'all',
  relationCreateDialogOpen: false,
  propertySearchQuery: '',
  propertyClassFilter: 'all',
  propertyCreateDialogOpen: false,
  actionTypeCreateDialogOpen: false,
  inferenceRuleCreateDialogOpen: false,
  layoutSpacing: 50,
  instanceFilters: { ...defaultFilters },
  graphState: loadGraphState(),
  pendingNodePositions: null,
    pendingEdgeHandles: null,
  pendingLabelOffsets: null,
  isDirty: false,
  setDirty: (dirty) => set({ isDirty: dirty }),

  reasoningReasoner: 'HermiT',
  setReasoningReasoner: (reasoner) => set({ reasoningReasoner: reasoner }),
  reasoningTrigger: 0,
  triggerReasoning: () => set((s) => ({ reasoningTrigger: s.reasoningTrigger + 1 })),
  reasoningRunning: false,
  setReasoningRunning: (running) => set({ reasoningRunning: running }),
  validationTrigger: 0,
  triggerValidation: () => set((s) => ({ validationTrigger: s.validationTrigger + 1 })),
  dataLoading: false,

  // 从 API 加载本体列表
  loadOntologies: async () => {
    try {
      const list = await api.fetchOntologies()
      if (list.length > 0) {
        const ontologies: Ontology[] = list.map((o) => ({
          id: o.id,
          name: o.name,
          version: o.version,
          description: o.description,
          status: o.status as 'draft' | 'published' | 'archived',
          icon: o.icon ?? undefined,
          color: o.color ?? undefined,
          guide: '',
          categories: (o.definition as any)?.categories ?? [],
          classCount: ((o.definition as any)?.classes ?? []).length,
          relationCount: ((o.definition as any)?.relations ?? []).length,
          propertyCount: ((o.definition as any)?.properties ?? []).length,
          createdAt: o.created_at,
          updatedAt: o.updated_at,
        }))
        set({ ontologies })
      }
    } catch {
      // API 不可用时使用 mock 数据
    }
  },

  // 从 API 加载本体完整数据
  selectOntologyFromApi: async (id: string) => {
    const prevId = get().currentOntologyId
    set({ dataLoading: true })
    try {
      const [ontoResp, instResp] = await Promise.all([
        api.fetchOntology(id),
        api.fetchInstances(id),
      ])

      const def = ontoResp.definition as any

      // 规范化 relations，确保所有字段都有默认值
      const normRelations = ((def.relations ?? []) as any[]).map((r: any) => ({
        ...r,
        endpoints: r.endpoints || [],
        properties: r.properties || [],
        domainClassIds: r.domainClassIds || [],
        rangeClassIds: r.rangeClassIds || [],
      }))

      const instances: Instance[] = instResp.map((i) => ({
        id: i.id,
        ontologyId: id,
        classId: i.class_id,
        name: i.name,
        description: (i.data as any)?.description ?? '',
        properties: i.data,
        relations: (i.data as any)?._relations ?? [],
        createdAt: i.created_at,
        updatedAt: i.updated_at,
      }))

      const graphStateFromApi = def.graphState as GraphState | null
      const currentGS = get().graphState[id]
      const mergedGS = currentGS || graphStateFromApi

      // 同本体切换（如页面间导航）保留选中状态；跨本体切换才重置
      const isSameOntology = prevId === id

      set({
        currentOntologyId: id,
        classes: (def.classes ?? []) as OntologyClass[],
        relations: normRelations as Relation[],
        properties: (def.properties ?? []) as Property[],
        inferenceRules: (def.inferenceRules ?? []) as InferenceRule[],
        actionTypes: (def.actionTypes ?? []) as ActionType[],
        instances,
        graphState: mergedGS ? { ...get().graphState, [id]: mergedGS } : get().graphState,
        // 同本体切换保留选中状态
        selectedClassId: isSameOntology ? get().selectedClassId : null,
        selectedInstanceId: isSameOntology ? get().selectedInstanceId : null,
        classGraphExploreMode: isSameOntology ? get().classGraphExploreMode : false,
        classSearchQuery: isSameOntology ? get().classSearchQuery : '',
        instanceSearchQuery: isSameOntology ? get().instanceSearchQuery : '',
        relationSearchQuery: isSameOntology ? get().relationSearchQuery : '',
        propertySearchQuery: isSameOntology ? get().propertySearchQuery : '',
        instanceClassFilter: isSameOntology ? get().instanceClassFilter : 'all',
        relationClassFilter: isSameOntology ? get().relationClassFilter : 'all',
        propertyClassFilter: isSameOntology ? get().propertyClassFilter : 'all',
        reasoningRunning: isSameOntology ? get().reasoningRunning : false,
        reasoningResult: isSameOntology ? get().reasoningResult : null,
        pendingNodePositions: isSameOntology ? get().pendingNodePositions : null,
        pendingEdgeHandles: isSameOntology ? get().pendingEdgeHandles : null,
        pendingLabelOffsets: isSameOntology ? get().pendingLabelOffsets : null,
        isDirty: isSameOntology ? get().isDirty : false,
        instanceFilters: isSameOntology ? get().instanceFilters : {
          search: '',
          classIds: [],
          status: 'all',
          labelThreshold: 20,
          forceLinkDistance: 200,
          forceRepulsion: -600,
        },
      })
    } catch (err) {
      console.warn('API 加载失败，回退到本地数据:', err)
      const state = get()
      state.selectOntology(id)
    } finally {
      set({ dataLoading: false })
    }
  },

  syncToAPI: async () => {
    const state = get()
    if (!state.currentOntologyId) return
    const currentGS = state.graphState[state.currentOntologyId]
    try {
      await api.updateOntology(state.currentOntologyId, {
        definition: {
          classes: state.classes,
          relations: state.relations,
          properties: state.properties,
          inferenceRules: state.inferenceRules,
          actionTypes: state.actionTypes,
          graphState: currentGS ?? null,
        },
      })
    } catch (err) {
      console.warn('[syncToAPI] 同步到 API 失败:', err)
    }
  },

  selectOntology: (id: string) => {
    const saved = loadUserData()[id]
    // 迁移旧数据：没有 endpoints 的 Relation 转换为新格式
    const migratedRelations = saved?.relations
      ? saved.relations.map((r: any) => ({
          ...r,
          endpoints: r.endpoints || (r.sourceClassId && r.targetClassId
            ? [{ sourceClassId: r.sourceClassId, targetClassId: r.targetClassId }]
            : []),
          domainClassIds: r.domainClassIds || [],
          rangeClassIds: r.rangeClassIds || [],
        }))
      : undefined
    // 迁移旧数据：classId/required → bindings
    const migratedProperties = saved?.properties
      ? saved.properties.map((p: any) => ({
          ...p,
          bindings: p.bindings || (p.classId ? [{ classId: p.classId, required: p.required || false, defaultValue: p.defaultValue, constraints: p.constraints }] : p.classIds ? p.classIds.map((cid: string) => ({ classId: cid, required: p.required || false, defaultValue: p.defaultValue, constraints: p.constraints })) : []),
        }))
      : undefined
    set({
      currentOntologyId: id,
      classes: saved?.classes ? saved.classes : getMockClasses(id),
      relations: migratedRelations || getMockRelations(id),
      properties: migratedProperties || getMockProperties(id),
      instances: saved?.instances ? saved.instances : getMockInstances(id),
      inferenceRules: saved?.inferenceRules
        ? saved.inferenceRules.map((r: any) => ({
            ...r,
            variables: r.variables || (r.classId ? [{ id: 'v1', name: 'v1', classId: r.classId }] : []),
            relationConditions: r.relationConditions || [],
            conditions: (r.conditions || []).map((c: any) => ({ ...c, variableId: c.variableId || 'v1' })),
            conclusions: (r.conclusions || []).map((c: any) => ({ ...c, variableId: c.variableId || 'v1' })),
          }))
        : getMockInferenceRules(id),
      actionTypes: saved?.actionTypes ? saved.actionTypes : getMockActionTypes(id),
      selectedClassId: null,
      selectedInstanceId: null,
      instanceFilters: { ...defaultFilters },
    })

    // 恢复视图控制面板设置
    const gs = loadGraphState()[id]
    if (gs?.viewSettings) {
      const vs = gs.viewSettings
      set({
        classGraphLayout: vs.layout ?? 'layered',
        layoutSpacing: vs.layoutSpacing ?? 50,
        classShowEdgeLabels: vs.showEdgeLabels ?? false,
        classShowGrid: vs.showGrid ?? true,
        classShowMiniMap: vs.showMiniMap ?? true,
        classEdgeShape: vs.edgeShape ?? 'bezier',
      })
    }
  },

  setClassGraphLayout: (layout) => set({ classGraphLayout: layout, isDirty: true }),
  setLayoutDirection: (dir) => set({ layoutDirection: dir, isDirty: true }),

  setClassGraphExploreMode: (mode) => set({ classGraphExploreMode: mode }),

  setLayoutSpacing: (spacing) => set({ layoutSpacing: spacing, isDirty: true }),

  setClassSearchQuery: (query) => set({ classSearchQuery: query }),

  setInstanceSearchQuery: (query) => set({ instanceSearchQuery: query }),

  setInstanceCreateDialogOpen: (open) => set({ instanceCreateDialogOpen: open }),

  setInstanceViewMode: (mode) => set({ instanceViewMode: mode }),

  setInstanceClassFilter: (classId) => set({ instanceClassFilter: classId }),



  setRelationSearchQuery: (query) => set({ relationSearchQuery: query }),
  setRelationClassFilter: (classId) => set({ relationClassFilter: classId }),

  setRelationCreateDialogOpen: (open) => set({ relationCreateDialogOpen: open }),

  setPropertySearchQuery: (query) => set({ propertySearchQuery: query }),
  setPropertyClassFilter: (classId) => set({ propertyClassFilter: classId }),

  setPropertyCreateDialogOpen: (open) => set({ propertyCreateDialogOpen: open }),

  setActionTypeCreateDialogOpen: (open) => set({ actionTypeCreateDialogOpen: open }),

  setInferenceRuleCreateDialogOpen: (open) => set({ inferenceRuleCreateDialogOpen: open }),

  setInstanceFilters: (filters) =>
    set((state) => ({
      instanceFilters: { ...state.instanceFilters, ...filters },
    })),

  selectClass: (id) => set({ selectedClassId: id }),

  selectInstance: (id) => set({ selectedInstanceId: id }),

  addClass: (data) => {
    const state = get()
    const id = `${state.currentOntologyId}-class-${Date.now()}`
    const now = new Date().toISOString().split('T')[0]
    set({ classes: [...state.classes, { ...data, id, createdAt: now, updatedAt: now }], isDirty: true })
    get().syncToAPI()
  },

  addRelation: (data: Omit<Relation, 'id'>) => {
    const state = get()
    const id = `${state.currentOntologyId}-rel-${Date.now()}`
    set({ relations: [...state.relations, { ...data, id }], isDirty: true })
    get().syncToAPI()
    return id
  },

  updateRelation: (id: string, data: Partial<Omit<Relation, 'id'>>) => {
    set((state) => ({
      relations: state.relations.map((r) => (r.id === id ? { ...r, ...data } : r)),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  deleteRelation: (id: string) => {
    set((state) => ({
      relations: state.relations.filter((r) => r.id !== id),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  addInferenceRule: (data) => {
    const state = get()
    const id = `${state.currentOntologyId}-ir-${Date.now()}`
    set({ inferenceRules: [...state.inferenceRules, { ...data, id }], isDirty: true })
    get().syncToAPI()
    return id
  },

  updateInferenceRule: (id, data) => {
    set((state) => ({
      inferenceRules: state.inferenceRules.map((r) => (r.id === id ? { ...r, ...data } : r)),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  deleteInferenceRule: (id) => {
    set((state) => ({
      inferenceRules: state.inferenceRules.filter((r) => r.id !== id),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  addActionType: (data) => {
    const state = get()
    const id = `${state.currentOntologyId}-at-${Date.now()}`
    set({
      actionTypes: [...state.actionTypes, { ...data, id, createdAt: new Date().toISOString().split('T')[0], updatedAt: new Date().toISOString().split('T')[0] }],
      isDirty: true,
    })
    get().syncToAPI()
    return id
  },

  updateActionType: (id, data) => {
    set((state) => ({
      actionTypes: state.actionTypes.map((a) => (a.id === id ? { ...a, ...data, updatedAt: new Date().toISOString().split('T')[0] } : a)),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  deleteActionType: (id) => {
    set((state) => ({
      actionTypes: state.actionTypes.filter((a) => a.id !== id),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  addInstance: (data) => {
    const state = get()
    const id = `${state.currentOntologyId}-inst-${Date.now()}`
    const now = new Date().toISOString().split('T')[0]
    const instance = { ...data, id, createdAt: now, updatedAt: now }
    set({ instances: [...state.instances, instance], isDirty: true })
    // 同步到 API（实例有独立表）
    api.createInstance(state.currentOntologyId!, {
      class_id: data.classId,
      name: data.name,
      data: { ...(data.properties ?? {}), _relations: data.relations || [] },
    }).catch(() => {})
    return id
  },

  updateInstance: (id, data) => {
    set((state) => ({
      instances: state.instances.map((i) => (i.id === id ? { ...i, ...data, updatedAt: new Date().toISOString().split('T')[0] } : i)),
      isDirty: true,
    }))
    // 同步到 API
    if (data.properties || data.relations || data.name || data.classId) {
      const inst = get().instances.find((i) => i.id === id)
      if (inst) {
        api.updateInstance(id, {
          class_id: inst.classId,
          name: inst.name,
          data: { ...(inst.properties ?? {}), _relations: inst.relations || [] },
        }).catch(() => {})
      }
    }
  },

  deleteInstance: (id) => {
    set((state) => ({
      instances: state.instances.filter((i) => i.id !== id),
      isDirty: true,
    }))
    api.deleteInstance(id).catch(() => {})
  },

  updateClass: (id, data) => {
    set((state) => ({
      classes: state.classes.map((c) => (c.id === id ? { ...c, ...data, updatedAt: new Date().toISOString().split('T')[0] } : c)),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  deleteClass: (id) => {
    set((state) => ({
      classes: state.classes.filter((c) => c.id !== id),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  addProperty: (data: Omit<Property, 'id'>) => {
    const state = get()
    const id = `${state.currentOntologyId}-prop-${Date.now()}`
    set({ properties: [...state.properties, { ...data, id }], isDirty: true })
    get().syncToAPI()
    return id
  },

  updateProperty: (id: string, data: Partial<Omit<Property, 'id'>>) => {
    set((state) => ({
      properties: state.properties.map((p) => (p.id === id ? { ...p, ...data } : p)),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  deleteProperty: (id: string) => {
    set((state) => ({
      properties: state.properties.filter((p) => p.id !== id),
      isDirty: true,
    }))
    get().syncToAPI()
  },

  updateGraphState: (ontologyId: string, partial: Partial<GraphState>) =>
    set((state) => {
      const current = state.graphState[ontologyId] || { layered: {}, force: {}, edgeHandles: {}, labelOffsets: {} }
      const next = {
        ...state.graphState,
        [ontologyId]: {
          layered: { ...current.layered, ...partial.layered },
          force: { ...current.force, ...partial.force },
          edgeHandles: { ...current.edgeHandles, ...partial.edgeHandles },
          labelOffsets: { ...current.labelOffsets, ...partial.labelOffsets },
        },
      }
      saveGraphState(next)
      return { graphState: next }
    }),

  setPendingNodePositions: (positions) => set({ pendingNodePositions: positions }),

  setPendingEdgeHandles: (handles) => set({ pendingEdgeHandles: handles }),

  setPendingLabelOffsets: (offsets) => set({ pendingLabelOffsets: offsets }),

  saveGraphLayout: (ontologyId: string) => {
    const state = get()
    const pendingPos = state.pendingNodePositions
    const pendingHandles = state.pendingEdgeHandles
    const pendingLabels = state.pendingLabelOffsets
    const current = state.graphState[ontologyId] || { layered: {}, force: {}, edgeHandles: {}, labelOffsets: {} }
    const updates: any = { ...current }

    // 视图设置
    updates.viewSettings = {
      layout: state.classGraphLayout,
      layoutSpacing: state.layoutSpacing,
      showEdgeLabels: state.classShowEdgeLabels,
      showGrid: state.classShowGrid,
      showMiniMap: state.classShowMiniMap,
      edgeShape: state.classEdgeShape,
    }

    if (!pendingPos && !pendingHandles && !pendingLabels) {
      const next = { ...state.graphState, [ontologyId]: updates }
      saveGraphState(next)
      set({ graphState: next, isDirty: false })
      get().syncToAPI()
      return
    }
    if (pendingPos) {
      updates.layered = { ...current.layered, ...pendingPos }
      updates.force = { ...current.force, ...pendingPos }
    }
    if (pendingHandles) {
      updates.edgeHandles = { ...current.edgeHandles, ...pendingHandles }
    }
    if (pendingLabels) {
      updates.labelOffsets = { ...(current.labelOffsets || {}), ...pendingLabels }
    }
    const next = { ...state.graphState, [ontologyId]: updates }
    saveGraphState(next)
    set({ graphState: next, pendingNodePositions: null, pendingEdgeHandles: null, pendingLabelOffsets: null, isDirty: false })
    // 同步到 API
    get().syncToAPI()
  },

  saveOntology: (ontologyId: string) => {
    const state = get()
    saveOntologyData(ontologyId, {
      classes: state.classes,
      relations: state.relations,
      properties: state.properties,
      inferenceRules: state.inferenceRules,
      actionTypes: state.actionTypes,
      instances: state.instances,
    })
    // 同时保存图状态
    const current = state.graphState[ontologyId] || { layered: {}, force: {}, edgeHandles: {}, labelOffsets: {} }
    const pendingPos = state.pendingNodePositions
    const pendingHandles = state.pendingEdgeHandles
    const pendingLabels = state.pendingLabelOffsets

    const next = {
      ...state.graphState,
      [ontologyId]: {
        layered: pendingPos ? { ...current.layered, ...pendingPos } : current.layered,
        force: pendingPos ? { ...current.force, ...pendingPos } : current.force,
        edgeHandles: pendingHandles ? { ...current.edgeHandles, ...pendingHandles } : current.edgeHandles,
        labelOffsets: pendingLabels ? { ...(current.labelOffsets || {}), ...pendingLabels } : current.labelOffsets,
        viewSettings: {
          layout: state.classGraphLayout,
          layoutSpacing: state.layoutSpacing,
          showEdgeLabels: state.classShowEdgeLabels,
          showGrid: state.classShowGrid,
          showMiniMap: state.classShowMiniMap,
          edgeShape: state.classEdgeShape,
        },
      },
    }
    saveGraphState(next)
    set({ graphState: next, pendingNodePositions: null, pendingEdgeHandles: null, pendingLabelOffsets: null, isDirty: false })
    // 同步到 API
    get().syncToAPI()
  },
}))

// Selectors
export function getCurrentOntology(state: OntologyStore): Ontology | undefined {
  return state.ontologies.find((o) => o.id === state.currentOntologyId)
}

export function getClassById(state: OntologyStore, id: string): OntologyClass | undefined {
  return state.classes.find((c) => c.id === id)
}

export function getFilteredInstances(state: OntologyStore): Instance[] {
  const { instances, instanceFilters } = state
  return instances.filter((inst) => {
    if (instanceFilters.status !== 'all' && inst.status !== instanceFilters.status) return false
    if (instanceFilters.classIds.length > 0 && !instanceFilters.classIds.includes(inst.classId)) return false
    if (instanceFilters.search) {
      const q = instanceFilters.search.toLowerCase()
      if (!inst.name.toLowerCase().includes(q) && !inst.description.toLowerCase().includes(q)) return false
    }
    return true
  })
}