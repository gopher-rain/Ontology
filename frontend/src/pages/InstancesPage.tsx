import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { type Node, type Edge, MarkerType, ReactFlowProvider, ConnectionMode, SmoothStepEdge } from 'reactflow'
import 'reactflow/dist/style.css'
import { useOntologyStore } from '@/store/ontologyStore'
import type { Instance, DataType, Relation } from '@/types'
import { DATA_TYPE_LABELS } from '@/types'
import { OntologyGraph } from '@/components/OntologyGraph'
import ClassNode from '@/components/ClassNode'
import DraggableLabelEdge from '@/components/DraggableLabelEdge'
import SelfLoopEdge from '@/components/SelfLoopEdge'
import SubclassEdge from '@/components/SubclassEdge'
import { getMockGraphState } from '@/lib/mock-data'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useSidebar } from '@/components/ui/sidebar'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Search, Plus, Pencil, Trash2, Box, ChevronRight, ChevronDown, Info, Share2 } from 'lucide-react'
import { getIconComponentByName } from '@/lib/icon-utils'

const DEFAULT_FORM = {
  name: '',
  description: '',
  classId: '',
}

const nodeTypes = { classNode: ClassNode }
const edgeTypes = { draggableLabel: DraggableLabelEdge, smoothstep: SmoothStepEdge, selfLoop: SelfLoopEdge, subclass: SubclassEdge }

// ==================== 主页面组件 ====================

export default function InstancesPage() {
  const { id } = useParams<{ id: string }>()

  // 通用 store 状态
  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)
  const classes = useOntologyStore((s) => s.classes)
  const properties = useOntologyStore((s) => s.properties)
  const relations = useOntologyStore((s) => s.relations)
  const instances = useOntologyStore((s) => s.instances)

  // 视图状态
  const instanceSearchQuery = useOntologyStore((s) => s.instanceSearchQuery)
  const setInstanceSearchQuery = useOntologyStore((s) => s.setInstanceSearchQuery)
  const setInstanceViewMode = useOntologyStore((s) => s.setInstanceViewMode)
  const instanceViewMode = useOntologyStore((s) => s.instanceViewMode)
  const instanceClassFilter = useOntologyStore((s) => s.instanceClassFilter)
  const setInstanceClassFilter = useOntologyStore((s) => s.setInstanceClassFilter)
  const instanceCreateDialogOpen = useOntologyStore((s) => s.instanceCreateDialogOpen)
  const setInstanceCreateDialogOpen = useOntologyStore((s) => s.setInstanceCreateDialogOpen)

  // CRUD
  const addInstance = useOntologyStore((s) => s.addInstance)
  const updateInstance = useOntologyStore((s) => s.updateInstance)
  const deleteInstance = useOntologyStore((s) => s.deleteInstance)

  // 本地状态
  const [classSearch, setClassSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [leftPanelWidth, setLeftPanelWidth] = useState(256)
  const [resizing, setResizing] = useState(false)
  const resizeRef = useRef({ startX: 0, startWidth: 0 })
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)
  const viewInst = viewId ? instances.find((i) => i.id === viewId) : null

  const [name, setName] = useState(DEFAULT_FORM.name)
  const [description, setDescription] = useState(DEFAULT_FORM.description)
  const [classId, setClassId] = useState(DEFAULT_FORM.classId)
  const [propValues, setPropValues] = useState<Record<string, unknown>>({})
  interface TempRelation { key: string; relationId: string; targetInstanceId: string }
  const [tempRelations, setTempRelations] = useState<TempRelation[]>([])

  // 图右键菜单
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; type: 'node' | 'edge'; id?: string } | null>(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)

  // 悬浮提示
  const [tooltip, setTooltip] = useState<{ nodeId?: string; edgeId?: string; x: number; y: number } | null>(null)
  const hoveredNodeRef = useRef<string | null>(null)

  // 图视图选项
  const [graphLayout, setGraphLayout] = useState<'force' | 'layered'>('layered')
  const [layoutSpacing, setLayoutSpacing] = useState(50)
  const [layoutTrigger, setLayoutTrigger] = useState(0)
  const [showEdgeLabels, setShowEdgeLabels] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [showMiniMap, setShowMiniMap] = useState(true)
  const [edgeShape, setEdgeShape] = useState<'bezier' | 'smoothstep' | 'straight'>('bezier')
  const [edgeAnimation, setEdgeAnimation] = useState<'static' | 'dynamic'>('static')

  // 实例选中状态
  const selectedInstanceId = useOntologyStore((s) => s.selectedInstanceId)
  const selectInstance = useOntologyStore((s) => s.selectInstance)
  const selectedClassId = useOntologyStore((s) => s.selectedClassId)
  const selectClass = useOntologyStore((s) => s.selectClass)
  const graphState = useOntologyStore((s) => s.graphState)
  const currentOntologyId = useOntologyStore((s) => s.currentOntologyId)
  const updateGraphState = useOntologyStore((s) => s.updateGraphState)

  // 选中的实例
  const selectedInstance = useMemo(
    () => (selectedInstanceId ? instances.find((i) => i.id === selectedInstanceId) : null),
    [selectedInstanceId, instances],
  )

  // 探索模式：计算与选中实例的类直接关联的类节点
  const exploreNodes = useMemo(() => {
    if (!selectedInstance) return null
    const connected = new Set<string>()
    const classId = selectedInstance.classId
    connected.add(classId)
    relations.forEach((r) => {
      r.endpoints.forEach((ep) => {
        if (ep.sourceClassId === classId) connected.add(ep.targetClassId)
        if (ep.targetClassId === classId) connected.add(ep.sourceClassId)
      })
    })
    return connected
  }, [selectedInstance, relations])

  // 类筛选探索模式：基于左侧类树筛选，仅显示选中类及其关联类
  const filterExploreNodes = useMemo(() => {
    if (instanceClassFilter === 'all') return null
    const connected = new Set<string>()
    connected.add(instanceClassFilter)
    relations.forEach((r) => {
      r.endpoints.forEach((ep) => {
        if (ep.sourceClassId === instanceClassFilter) connected.add(ep.targetClassId)
        if (ep.targetClassId === instanceClassFilter) connected.add(ep.sourceClassId)
      })
    })
    return connected
  }, [instanceClassFilter, relations])

  // activeExploreNodes：仅在搜索框有内容时启用探索模式
  const activeExploreNodes = instanceSearchQuery.trim() ? (selectedInstance ? exploreNodes : filterExploreNodes) : null

  // 图数据：基于 Class 图（非 Instance 图）
  const graphFilteredClasses = useMemo(() => {
    return classes
  }, [classes])

  const baseNodes = useMemo<Node[]>(() => {
    return graphFilteredClasses.map((c) => ({
      id: c.id,
      type: 'classNode',
      data: {
        label: c.label || c.name,
        name: c.name,
        description: c.description,
        icon: c.icon || 'Box',
        color: c.iconColor || '#a78bfa',
        isDeprecated: c.isDeprecated,
        borderStyle: c.borderStyle,
        properties: properties.filter((p) => p.bindings.some((b: any) => b.classId === c.id)),
        highlighted: c.id === instanceClassFilter,
      },
      position: { x: 0, y: 0 },
    }))
  }, [graphFilteredClasses, properties, instanceClassFilter])

  // 关联实例映射：classId → { instanceId, instanceName }（含正向和反向关系）
  const relatedInstanceMap = useMemo(() => {
    if (!selectedInstance) return {}
    const map: Record<string, { instanceId: string; instanceName: string }> = {}
    // 正向：选中实例的 relations
    ;(selectedInstance.relations || []).forEach((rel) => {
      const targetInst = instances.find((i) => i.id === rel.targetInstanceId)
      if (targetInst) {
        map[targetInst.classId] = { instanceId: targetInst.id, instanceName: targetInst.name }
      }
    })
    // 反向：其他实例的 relations 指向选中实例
    instances.forEach((inst) => {
      if (inst.id === selectedInstance.id) return
      const hasReverse = inst.relations.some((r) => r.targetInstanceId === selectedInstance.id)
      if (hasReverse) {
        map[inst.classId] = { instanceId: inst.id, instanceName: inst.name }
      }
    })
    return map
  }, [selectedInstance, instances])

  const graphNodes = useMemo<Node[]>(() => {
    if (baseNodes.length === 0) return []
    // 从 relatedInstanceMap 构建 classId → 实例名映射（含正向和反向）
    const relatedInstanceLabel: Record<string, string> = {}
    Object.entries(relatedInstanceMap).forEach(([clsId, info]) => {
      relatedInstanceLabel[clsId] = info.instanceName
    })
    const noInstance = !selectedInstance && !instanceSearchQuery.trim()
    const isFilterOnly = instanceClassFilter !== 'all' && noInstance
    return baseNodes.map((n) => {
      const isFocusClass = selectedInstance && n.id === selectedInstance.classId
      const isRelated = activeExploreNodes && activeExploreNodes.has(n.id) && n.id !== selectedInstance?.classId
      const hasInstance = isFocusClass || !!relatedInstanceLabel[n.id]
      // 焦点节点用选中实例名，关联节点有实例则用实例名，否则用类名
      const label = isFocusClass
        ? selectedInstance!.name
        : isRelated && relatedInstanceLabel[n.id]
          ? relatedInstanceLabel[n.id]
          : n.data.label
      return {
        ...n,
        data: {
          ...n.data,
          label,
          isInstanceOverlay: isFocusClass || !!(isRelated && relatedInstanceLabel[n.id]),
          instanceName: isFocusClass ? selectedInstance!.name : relatedInstanceLabel[n.id],
        },
        // 仅筛选模式：当前筛选的类高亮，其余变暗
        style: isFilterOnly
          ? (n.id === instanceClassFilter ? undefined : { opacity: 0.15, filter: 'grayscale(1)' })
          : noInstance
            ? { opacity: 0.15, filter: 'grayscale(1)' }
            : activeExploreNodes && (!activeExploreNodes.has(n.id) || (selectedInstance && !hasInstance))
              ? { opacity: 0.15, filter: 'grayscale(1)' }
              : undefined,
        selected: isFocusClass,
      }
    })
  }, [baseNodes, selectedInstance, activeExploreNodes, relatedInstanceMap])

  const rfEdges = useMemo<Edge[]>(() => {
    const relationEdges = relations.flatMap((r) =>
      r.endpoints
        .filter(
          (ep) =>
            graphFilteredClasses.some((c) => c.id === ep.sourceClassId) &&
            graphFilteredClasses.some((c) => c.id === ep.targetClassId),
        )
        .map((ep) => {
          const sourceClass = graphFilteredClasses.find((c) => c.id === ep.sourceClassId)
          const color = sourceClass?.iconColor || '#a78bfa'
          const edgeId = r.endpoints.length > 1 ? `${r.id}-${ep.sourceClassId}-${ep.targetClassId}` : r.id
          return {
            id: edgeId,
            source: ep.sourceClassId,
            target: ep.targetClassId,
            label: showEdgeLabels ? (activeExploreNodes && !(activeExploreNodes.has(ep.sourceClassId) && activeExploreNodes.has(ep.targetClassId)) ? undefined : r.name) : undefined,
            type: 'draggableLabel',
            reconnectable: true,
            style: { stroke: color, strokeWidth: 1.5, opacity: 0.6 },
            markerEnd: { type: MarkerType.ArrowClosed, color },
            labelStyle: { fill: '#e4e4e7', fontSize: 11, fontWeight: 400 },
            labelBgStyle: { fill: '#1a1a24', fillOpacity: 0.95 },
            labelBgPadding: [8, 4] as [number, number],
            labelBgBorderRadius: 6,
            data: { edgeShape },
          }
        }),
    )
    const subClassOfEdges = graphFilteredClasses
      .filter((c) => c.parentClassId && graphFilteredClasses.some((fc) => fc.id === c.parentClassId))
      .map((c) => ({
        id: `subclass-${c.id}`,
        source: c.id,
        target: c.parentClassId!,
        type: 'subclass',
        data: { edgeShape },
        style: { stroke: '#52525b', strokeWidth: 1.5, strokeDasharray: '6,4' },
        markerEnd: { type: MarkerType.Arrow, color: '#52525b', width: 20, height: 20 },
        selectable: false,
        reconnectable: false,
      }))
    return [...relationEdges, ...subClassOfEdges]
  }, [relations, graphFilteredClasses, showEdgeLabels, activeExploreNodes, edgeShape])

  const graphEdges = useMemo<Edge[]>(() => {
    const saved = currentOntologyId ? graphState[currentOntologyId] : undefined
    return rfEdges.map((edge) => {
      const savedHandle = saved?.edgeHandles[edge.id]
      const noInstance = !selectedInstance && !instanceSearchQuery.trim()
      // 选中实例或类筛选探索模式：关联范围外的边变暗
      const dimmed = noInstance
        ? true
        : activeExploreNodes && !(activeExploreNodes.has(edge.source) && activeExploreNodes.has(edge.target))
      // 选中实例且动画为动态时，关联范围内的关系边显示数据流动效果（排除子类边）
      const isFlowEdge = edgeAnimation === 'dynamic' && !!selectedInstance && !dimmed && !edge.id.startsWith('subclass-')
      const base = savedHandle
        ? { ...edge, sourceHandle: savedHandle.sourceHandle, targetHandle: savedHandle.targetHandle }
        : edge.source === edge.target
          ? { ...edge, type: 'selfLoop', zIndex: 1000, sourceHandle: 'right-src-80', targetHandle: 'top-90' }
          : { ...edge, sourceHandle: 'bottom-50', targetHandle: 'top-50' }
      if (dimmed) {
        return { ...base, style: { ...base.style, opacity: 0.08 }, animated: false }
      }
      return { ...base, animated: isFlowEdge }
    })
  }, [rfEdges, graphState, currentOntologyId, activeExploreNodes, selectedInstance, edgeAnimation])

  // 初始加载图状态
  useEffect(() => {
    if (!currentOntologyId || baseNodes.length === 0) return
    const saved = graphState[currentOntologyId]
    if (saved?.[graphLayout] && saved?.edgeHandles && Object.keys(saved.edgeHandles).length > 0) return
    const mockState = getMockGraphState(currentOntologyId)
    updateGraphState(currentOntologyId, {
      layered: mockState.layered,
      force: mockState.force,
      edgeHandles: mockState.edgeHandles,
    })
  }, [currentOntologyId, baseNodes.length])

  // 图交互回调
  const focusNodeId = selectedInstance ? selectedInstance.classId : null

  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (!selectedInstance) {
        // 未选中实例：点击节点 = 点击左侧类树
        setInstanceClassFilter(node.id === instanceClassFilter ? 'all' : node.id)
        return
      }
      // 选中实例时的探索模式
      if (node.id === selectedInstance.classId) {
        // 点击中心节点 → 取消选中
        selectInstance(null)
        setInstanceSearchQuery('')
        setInstanceClassFilter('all')
      } else {
        // 点击关联节点 → 有实例则切换实例，否则仅切换类筛选
        const linked = relatedInstanceMap[node.id]
        if (linked) {
          selectInstance(linked.instanceId)
          setInstanceSearchQuery(linked.instanceName)
        } else {
          selectInstance(null)
          setInstanceSearchQuery('')
        }
        setInstanceClassFilter(node.id)
      }
    },
    [selectedInstance, instanceClassFilter, relatedInstanceMap, selectInstance, setInstanceSearchQuery, setInstanceClassFilter],
  )

  const onPaneClick = useCallback(() => {
    if (!instanceSearchQuery.trim()) {
      selectInstance(null)
      setInstanceClassFilter('all')
    }
    setContextMenu(null)
    setSelectedEdgeId(null)
  }, [selectInstance, instanceSearchQuery, setInstanceClassFilter])

  const onNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: Node) => {
      if (!instanceSearchQuery.trim() || !selectedInstance || node.id !== selectedInstance.classId) return
      event.preventDefault()
      setContextMenu({ x: event.clientX, y: event.clientY, type: 'node' })
    },
    [instanceSearchQuery, selectedInstance],
  )

  const onEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: Edge) => {
      if (edge.id.startsWith('subclass-')) return
      event.preventDefault()
      setContextMenu({ x: event.clientX, y: event.clientY, type: 'edge', id: edge.id })
    },
    [],
  )

  const handleEdgeContextMenuAction = useCallback(() => {
    if (!contextMenu || contextMenu.type !== 'edge') return
    setSelectedEdgeId(contextMenu.id!)
    setContextMenu(null)
  }, [contextMenu])

  const selectedEdge = useMemo(() => {
    if (!selectedEdgeId) return null
    // 从边 ID 反查 relation
    const rel = relations.find((r) => {
      if (r.id === selectedEdgeId) return true
      // InstancesPage 的边 ID 格式：对于多端点关系是 r.id-source-target
      if (selectedEdgeId.startsWith(r.id + '-')) return true
      return false
    })
    if (!rel) return null
    return rel
  }, [selectedEdgeId, relations])

  // 悬浮提示回调
  const onNodeMouseEnter = useCallback((_event: React.MouseEvent, node: Node) => {
    hoveredNodeRef.current = node.id
    setTooltip({ nodeId: node.id, x: _event.clientX + 12, y: _event.clientY + 12 })
  }, [])

  const onNodeMouseLeave = useCallback(() => {
    hoveredNodeRef.current = null
    setTooltip(null)
  }, [])

  const onEdgeMouseEnter = useCallback((_event: React.MouseEvent, edge: Edge) => {
    if (edge.id.startsWith('subclass-')) return
    setTooltip({ edgeId: edge.id, x: _event.clientX + 12, y: _event.clientY + 12 })
  }, [])

  const onEdgeMouseLeave = useCallback(() => {
    setTooltip(null)
  }, [])

  const onPaneMouseMove = useCallback((event: React.MouseEvent) => {
    if (hoveredNodeRef.current) {
      setTooltip({
        nodeId: hoveredNodeRef.current,
        x: event.clientX + 12,
        y: event.clientY + 12,
      })
    }
  }, [])

  const tooltipData = useMemo(() => {
    if (!tooltip) return null
    if (tooltip.nodeId) {
      const cls = classes.find((c) => c.id === tooltip.nodeId)
      if (!cls) return null
      const classPropCount = properties.filter((p) => p.bindings.some((b: any) => b.classId === cls.id)).length
      // 关联节点有实例时，显示该实例已填写的属性数
      const inst = instances.find((i) => i.classId === tooltip.nodeId && i.id !== selectedInstance?.id)
      const instPropCount = inst ? Object.keys(inst.properties).filter(k => !k.startsWith('_')).length : null
      return {
        type: 'node' as const,
        name: cls.name,
        label: cls.label,
        instanceLabel: tooltip.nodeId === selectedInstance?.classId ? selectedInstance?.name : inst?.name,
        classPropCount,
        instPropCount,
        instanceFilledCount: tooltip.nodeId === selectedInstance?.classId && selectedInstance ? Object.keys(selectedInstance.properties).filter(k => !k.startsWith('_')).length : null,
      }
    }
    if (tooltip.edgeId) {
      // 从边 ID 反查 relation
      const rel = relations.find((r) => {
        if (r.id === tooltip.edgeId) return true
        if (tooltip.edgeId.startsWith(r.id + '-')) return true
        return false
      })
      if (!rel) return null
      return {
        type: 'edge' as const,
        name: rel.name,
        description: rel.description,
      }
    }
    return null
  }, [tooltip, classes, properties, relations, selectedInstance, instances])

  const graphInteractions = useMemo(() => ({
    onNodeClick,
    onPaneClick,
    onNodeContextMenu,
    onEdgeContextMenu,
    onNodeMouseEnter,
    onNodeMouseLeave,
    onEdgeMouseEnter,
    onEdgeMouseLeave,
    onPaneMouseMove,
    nodesConnectable: false,
    connectionMode: ConnectionMode.Loose,
    connectionRadius: 30,
  }), [onNodeClick, onPaneClick, onNodeContextMenu, onEdgeContextMenu, onNodeMouseEnter, onNodeMouseLeave, onEdgeMouseEnter, onEdgeMouseLeave, onPaneMouseMove])

  const graphPositionPersistence = useMemo(() => ({
    saved: currentOntologyId ? graphState[currentOntologyId]?.[graphLayout] : undefined,
  }), [currentOntologyId, graphState, graphLayout])

  const { setOpen: setSidebarOpen } = useSidebar()

  useEffect(() => { if (id) selectOntologyFromApi(id) }, [id, selectOntologyFromApi])
  useEffect(() => { if (instanceCreateDialogOpen) { openCreate(); setInstanceCreateDialogOpen(false) } }, [instanceCreateDialogOpen])
  useEffect(() => {
    if (instanceViewMode === 'graph') {
      const t = setTimeout(() => setSidebarOpen(false), 50)
      return () => clearTimeout(t)
    } else {
      setSidebarOpen(true)
    }
  }, [instanceViewMode])

  const isEdit = !!editingId

  const handleContextMenuAction = useCallback((action: 'view' | 'edit' | 'delete') => {
    if (!selectedInstance) return
    if (action === 'view') {
      setViewId(selectedInstance.id)
    } else if (action === 'edit') {
      openEdit(selectedInstance)
    } else if (action === 'delete') {
      setDeleteId(selectedInstance.id)
    }
    setContextMenu(null)
  }, [selectedInstance])

  // ==================== 通用 ====================

  const getClassName = (clsId: string) => classes.find((c) => c.id === clsId)?.label || classes.find((c) => c.id === clsId)?.name || clsId

  // ==================== 列表视图 ====================

  const filteredInstances = useMemo(() => {
    return instances.filter((inst) => {
      if (instanceClassFilter !== 'all' && inst.classId !== instanceClassFilter) return false
      if (instanceSearchQuery) {
        const q = instanceSearchQuery.toLowerCase()
        if (!inst.name.toLowerCase().includes(q) && !inst.description.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [instances, instanceSearchQuery, instanceClassFilter])

  const filteredClasses = useMemo(() => {
    if (!classSearch.trim()) return classes
    const q = classSearch.toLowerCase()
    return classes.filter((c) => c.name.toLowerCase().includes(q) || (c.label && c.label.toLowerCase().includes(q)))
  }, [classes, classSearch])

  const classTree = useMemo(() => {
    const roots = filteredClasses.filter((c) => !c.parentClassId)
    const children = filteredClasses.filter((c) => c.parentClassId)
    const build = (parent: typeof classes[0]): any => ({
      ...parent,
      children: children.filter((c) => c.parentClassId === parent.id).map(build),
    })
    return roots.map(build)
  }, [filteredClasses])

  const [collapsedClasses, setCollapsedClasses] = useState<Set<string>>(new Set())

  const classInstanceCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    instances.forEach((inst) => {
      counts[inst.classId] = (counts[inst.classId] || 0) + 1
    })
    return counts
  }, [instances])

  const handleClassFilterChange = useCallback((classId: string) => {
    setInstanceSearchQuery('')
    selectInstance(null)
    setInstanceClassFilter(classId)
  }, [setInstanceSearchQuery, selectInstance, setInstanceClassFilter])

  const renderClassTree = (nodes: any[], depth: number = 0): React.ReactNode[] => {
    return nodes.flatMap((cls) => {
      const IconComp = getIconComponentByName(cls.icon) || Box
      const count = classInstanceCounts[cls.id] || 0
      const isSelected = instanceClassFilter === cls.id
      const hasChildren = cls.children && cls.children.length > 0
      const isCollapsed = collapsedClasses.has(cls.id)
      const result = [
        <button key={cls.id} onClick={() => handleClassFilterChange(cls.id)}
          className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${isSelected ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
          style={{ paddingLeft: `${12 + depth * 16}px` }}
        >
          {hasChildren ? (
            <span onClick={(e) => { e.stopPropagation(); setCollapsedClasses((prev) => { const next = new Set(prev); if (next.has(cls.id)) next.delete(cls.id); else next.add(cls.id); return next }) }} className="rounded p-0.5 text-text-muted hover:text-text-secondary shrink-0 cursor-pointer">
              {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </span>
          ) : <div className="w-4 shrink-0" />}
          <div className={`flex h-6 w-6 items-center justify-center rounded text-xs ${isSelected ? 'bg-accent-purple/20' : 'bg-bg-tertiary'}`}>
            <IconComp className="h-3.5 w-3.5" style={{ color: cls.iconColor }} />
          </div>
          <span className="flex-1 text-left truncate">{cls.label || cls.name}</span>
          <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted">{count}</Badge>
        </button>,
      ]
      if (hasChildren && !isCollapsed) {
        result.push(...renderClassTree(cls.children, depth + 1))
      }
      return result
    })
  }

  // ==================== CRUD 表单逻辑 ====================

  const classBindings = useMemo(() => {
    if (!classId) return []
    const bindings: { propId: string; propName: string; dataType: DataType; required: boolean; bindingIdx: number }[] = []
    properties.forEach((prop) => {
      prop.bindings.forEach((b, i) => {
        if (b.classId === classId) {
          bindings.push({ propId: prop.id, propName: prop.name, dataType: prop.dataType, required: b.required, bindingIdx: i })
        }
      })
    })
    return bindings
  }, [classId, properties])

  const availableRelations = useMemo(() => {
    if (!classId) return []
    return relations.filter((r) => r.endpoints.some((ep) => ep.sourceClassId === classId))
  }, [classId, relations])

  const getRelationTargetClass = (relationId: string) => {
    const rel = relations.find((r) => r.id === relationId)
    if (!rel) return ''
    const ep = rel.endpoints.find((e) => e.sourceClassId === classId)
    return ep?.targetClassId || rel.endpoints[0]?.targetClassId || ''
  }

  const addRelation = () => setTempRelations([...tempRelations, { key: `rel-${Date.now()}`, relationId: '', targetInstanceId: '' }])
  const updateTempRelation = (key: string, u: Partial<TempRelation>) => setTempRelations(tempRelations.map((r) => (r.key === key ? { ...r, ...u } : r)))
  const removeTempRelation = (key: string) => setTempRelations(tempRelations.filter((r) => r.key !== key))

  const resetForm = () => {
    setName(DEFAULT_FORM.name)
    setDescription(DEFAULT_FORM.description)
    setClassId(DEFAULT_FORM.classId)
    setPropValues({})
    setTempRelations([])
    setEditingId(null)
  }

  const openCreate = () => {
    resetForm()
    setClassId(instanceClassFilter !== 'all' ? instanceClassFilter : '')
    setDialogOpen(true)
  }

  const openEdit = (inst: Instance) => {
    setEditingId(inst.id)
    setName(inst.name)
    setDescription(inst.description)
    setClassId(inst.classId)
    setPropValues(Object.fromEntries(Object.entries(inst.properties || {}).filter(([k]) => !k.startsWith('_'))))
    setTempRelations((inst.relations || []).map((r) => ({ key: r.relationId + r.targetInstanceId, relationId: r.relationId, targetInstanceId: r.targetInstanceId })))
    setDialogOpen(true)
  }

  const handleSubmit = () => {
    if (!name.trim() || !classId || !id) return
    const data = {
      ontologyId: id,
      classId,
      name: name.trim(),
      description: description.trim(),
      properties: { ...propValues },
      relations: tempRelations.filter((r) => r.relationId && r.targetInstanceId).map((r) => ({ relationId: r.relationId, targetInstanceId: r.targetInstanceId })),
    }
    if (isEdit) {
      updateInstance(editingId!, data)
    } else {
      addInstance(data)
    }
    resetForm()
    setDialogOpen(false)
  }

  const handleDelete = () => {
    if (deleteId) {
      deleteInstance(deleteId)
      setDeleteId(null)
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) resetForm()
    setDialogOpen(open)
  }

  const getPropValue = useCallback((propId: string, propName: string) => {
    return propValues[propId] ?? propValues[propName]
  }, [propValues])

  const renderPropertyInput = (binding: { propId: string; propName: string; dataType: DataType; required: boolean }) => {
    const rawValue = getPropValue(binding.propId, binding.propName)
    const onChange = (v: unknown) => setPropValues((prev) => ({ ...prev, [binding.propId]: v }))

    switch (binding.dataType) {
      case 'boolean':
        return (
          <div className="flex items-center gap-2">
            <Switch checked={rawValue === true} onCheckedChange={(v) => onChange(v)} />
            <span className="text-xs text-text-muted">{rawValue === true ? '是' : '否'}</span>
          </div>
        )
      case 'integer':
        return (
          <Input
            type="number"
            step="1"
            value={rawValue != null ? String(rawValue) : ''}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
            placeholder={`请输入${binding.propName}`}
          />
        )
      case 'decimal':
        return (
          <Input
            type="number"
            step="0.01"
            value={rawValue != null ? String(rawValue) : ''}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
            placeholder={`请输入${binding.propName}`}
          />
        )
      case 'date':
        return (
          <Input
            type="date"
            value={rawValue != null ? String(rawValue) : ''}
            onChange={(e) => onChange(e.target.value || undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
          />
        )
      case 'datetime':
        return (
          <Input
            type="datetime-local"
            value={rawValue != null ? String(rawValue) : ''}
            onChange={(e) => onChange(e.target.value || undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
          />
        )
      case 'text':
      default:
        return (
          <Input
            value={rawValue != null ? String(rawValue) : ''}
            onChange={(e) => onChange(e.target.value || undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
            placeholder={`请输入${binding.propName}`}
          />
        )
    }
  }

  // ==================== 渲染 ====================

  const handleResizeStart = (e: React.MouseEvent) => { e.preventDefault(); resizeRef.current = { startX: e.clientX, startWidth: leftPanelWidth }; setResizing(true) }
  useEffect(() => {
    if (!resizing) return
    const onMove = (e: MouseEvent) => setLeftPanelWidth(Math.max(180, Math.min(500, resizeRef.current.startWidth + (e.clientX - resizeRef.current.startX))))
    const onUp = () => setResizing(false)
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
  }, [resizing])

  return (
    <div className="flex h-full">
      {instanceViewMode === 'list' ? (
        <>
          {/* 左侧：类树 */}
          <div style={{ width: leftPanelWidth }} className="shrink-0 border-r border-border bg-bg-secondary flex flex-col min-h-0">
            <div className="px-3 py-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-text-muted" />
                <Input placeholder="筛选类..." value={classSearch} onChange={(e) => setClassSearch(e.target.value)} className="h-7 border-border bg-bg-tertiary pl-7 text-xs" />
              </div>
            </div>
            <ScrollArea className="flex-1 overflow-hidden">
              <div className="p-2 space-y-0.5">
                <button
                  onClick={() => handleClassFilterChange('all')}
                  className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${instanceClassFilter === 'all' ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
                >
                  <div className={`flex h-6 w-6 items-center justify-center rounded text-xs ${instanceClassFilter === 'all' ? 'bg-accent-purple/20' : 'bg-bg-tertiary'}`}><Box className="h-3.5 w-3.5" /></div>
                  <span className="flex-1 text-left">全部</span>
                  <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted">{instances.length}</Badge>
                </button>
                {filteredClasses.length === 0 ? (
                  <p className="text-xs text-text-muted text-center py-4">未找到匹配的类</p>
                ) : (
                  renderClassTree(classTree)
                )}
              </div>
            </ScrollArea>
          </div>
          <div onMouseDown={handleResizeStart} className={`w-px cursor-col-resize shrink-0 transition-colors ${resizing ? 'bg-accent-blue' : 'hover:bg-accent-blue/40'}`} />

          {/* 右侧：实例表格 */}
          <div className="flex-1 flex flex-col min-w-0">
            <div className="flex-1 overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-xs text-text-muted">名称</TableHead>
                    <TableHead className="text-xs text-text-muted">描述</TableHead>
                    <TableHead className="text-xs text-text-muted">所属类</TableHead>
                    <TableHead className="text-xs text-text-muted">属性值 / 关系</TableHead>
                    <TableHead className="text-right text-xs text-text-muted w-[80px]">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInstances.map((inst) => {
                    const propEntries = Object.entries(inst.properties).filter(([key]) => !key.startsWith('_')).slice(0, 2)
                    const relCount = inst.relations.length
                    const cls = classes.find((c) => c.id === inst.classId)
                    const IconComp = cls?.icon ? (getIconComponentByName(cls.icon) || Box) : Box
                    return (
                      <TableRow key={inst.id} className="border-border hover:bg-bg-hover cursor-pointer" onClick={() => setViewId(inst.id)}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-purple/15 text-xs text-accent-purple">
                              <IconComp className="h-3.5 w-3.5" />
                            </div>
                            <span className="text-sm font-medium text-text-primary">{inst.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-text-secondary max-w-[260px] truncate">
                          {inst.description || '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="border-border bg-bg-tertiary text-xs text-text-secondary">
                            {getClassName(inst.classId)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            {propEntries.map(([propId, val]) => {
                              const prop = properties.find((p) => p.id === propId)
                              return (
                                <span key={propId} className="text-xs text-text-secondary">
                                  <span className="text-text-muted">{prop?.name || propId}:</span> {String(val)}
                                </span>
                              )
                            })}
                            {propEntries.length === 0 && <span className="text-xs text-text-muted">—</span>}
                            {relCount > 0 && (
                              <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted self-start">
                                {relCount} 个关系
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-text-muted hover:text-text-primary"
                              onClick={(e) => { e.stopPropagation(); setInstanceSearchQuery(inst.name); selectInstance(inst.id); setInstanceClassFilter(inst.classId); setInstanceViewMode('graph') }}
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-text-muted hover:text-text-primary"
                              onClick={(e) => { e.stopPropagation(); openEdit(inst) }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-text-muted hover:text-accent-red"
                              onClick={(e) => { e.stopPropagation(); setDeleteId(inst.id) }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                  {filteredInstances.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-20 text-center text-text-muted">
                        {instanceSearchQuery || instanceClassFilter !== 'all' ? '未找到匹配的实例' : '暂无实例'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* 图视图：左侧类树 */}
          <div style={{ width: leftPanelWidth }} className="shrink-0 border-r border-border bg-bg-secondary flex flex-col min-h-0">
            <div className="px-3 py-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-text-muted" />
                <Input placeholder="筛选类..." value={classSearch} onChange={(e) => setClassSearch(e.target.value)} className="h-7 border-border bg-bg-tertiary pl-7 text-xs" />
              </div>
            </div>
            <ScrollArea className="flex-1 overflow-hidden">
              <div className="p-2 space-y-0.5">
                <button
                  onClick={() => handleClassFilterChange('all')}
                  className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${instanceClassFilter === 'all' ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
                >
                  <div className={`flex h-6 w-6 items-center justify-center rounded text-xs ${instanceClassFilter === 'all' ? 'bg-accent-purple/20' : 'bg-bg-tertiary'}`}><Box className="h-3.5 w-3.5" /></div>
                  <span className="flex-1 text-left">全部</span>
                  <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted">{instances.length}</Badge>
                </button>
                {filteredClasses.length === 0 ? (
                  <p className="text-xs text-text-muted text-center py-4">未找到匹配的类</p>
                ) : (
                  renderClassTree(classTree)
                )}
              </div>
            </ScrollArea>
          </div>
          <div onMouseDown={handleResizeStart} className={`w-px cursor-col-resize shrink-0 transition-colors ${resizing ? 'bg-accent-blue' : 'hover:bg-accent-blue/40'}`} />

          {/* 图区域 */}
          <div className="relative flex-1">
            <ReactFlowProvider>
            <OntologyGraph
              nodes={graphNodes}
              edges={graphEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              layout={graphLayout}
              layoutSpacing={layoutSpacing}
              layoutTrigger={layoutTrigger}
              nodeDimensions={{ width: 160, height: 44 }}
              showEdgeLabels={showEdgeLabels}
              showGrid={showGrid}
              showMiniMap={showMiniMap}
              minimapNodeColor={selectedInstance ? undefined : '#3f3f46'}
              interactions={graphInteractions}
              focusNodeId={focusNodeId}
              positionPersistence={graphPositionPersistence}
              onDisplayOptionsChange={(opts) => {
                if (opts.showEdgeLabels !== undefined) setShowEdgeLabels(opts.showEdgeLabels)
                if (opts.showGrid !== undefined) setShowGrid(opts.showGrid)
                if (opts.showMiniMap !== undefined) setShowMiniMap(opts.showMiniMap)
              }}
              onLayoutChange={(l) => { setGraphLayout(l); setLayoutTrigger((prev) => prev + 1) }}
              onLayoutSpacingChange={setLayoutSpacing}
              onLayoutSpacingCommit={() => setLayoutTrigger((prev) => prev + 1)}
              edgeShape={edgeShape}
              onEdgeShapeChange={setEdgeShape}
              edgeAnimation={edgeAnimation}
              onEdgeAnimationChange={setEdgeAnimation}
            />
            </ReactFlowProvider>
            {/* 悬浮提示 */}
            {tooltip && tooltipData && (
              <div
                className="fixed z-[9999] pointer-events-none rounded-lg border border-zinc-600 bg-zinc-800/95 p-2.5 shadow-lg backdrop-blur-sm"
                style={{ left: tooltip.x, top: tooltip.y }}
              >
                <div className="flex flex-col gap-1 max-w-48">
                  <span className="font-semibold text-xs text-zinc-100">
                    {tooltipData.name}
                    {tooltipData.type === 'node' && tooltipData.label && tooltipData.label !== tooltipData.name && (
                      <span className="text-zinc-400"> ({tooltipData.label})</span>
                    )}
                    {tooltipData.type === 'node' && tooltipData.instanceLabel && (
                      <span className="text-accent-purple"> · {tooltipData.instanceLabel}</span>
                    )}
                  </span>
                  {tooltipData.type === 'edge' && tooltipData.description && (
                    <p className="text-[10px] text-zinc-400 leading-relaxed line-clamp-3">{tooltipData.description}</p>
                  )}
                  {tooltipData.type === 'node' && (
                    <>
                      {tooltipData.instanceFilledCount != null ? (
                        <span className="text-[10px] text-zinc-500">已填 {tooltipData.instanceFilledCount}/{tooltipData.classPropCount} 个属性</span>
                      ) : tooltipData.instPropCount != null ? (
                        <span className="text-[10px] text-zinc-500">实例已填 {tooltipData.instPropCount}/{tooltipData.classPropCount} 个属性</span>
                      ) : (
                        <span className="text-[10px] text-zinc-500">{tooltipData.classPropCount} 个属性</span>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* 右键菜单 */}
            {contextMenu && (
              <div
                className="fixed z-[10000] rounded-lg border border-zinc-600 bg-zinc-800 p-2 shadow-xl"
                style={{ left: contextMenu.x, top: contextMenu.y }}
                onClick={() => setContextMenu(null)}
              >
                {contextMenu.type === 'edge' ? (
                  <button
                    className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-700"
                    onClick={() => handleEdgeContextMenuAction()}
                  >
                    <Info className="h-3.5 w-3.5" />
                    查看关系详情
                  </button>
                ) : selectedInstance ? (
                  <>
                    <button
                      className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-700"
                      onClick={() => handleContextMenuAction('view')}
                    >
                      <Info className="h-3.5 w-3.5" />
                      查看详情
                    </button>
                    <button
                      className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-700"
                      onClick={() => handleContextMenuAction('edit')}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      编辑实例
                    </button>
                    <button
                      className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-accent-red hover:bg-zinc-700"
                      onClick={() => handleContextMenuAction('delete')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      删除实例
                    </button>
                  </>
                ) : null}
              </div>
            )}

            {/* 边（关系）详情面板 */}
            {selectedEdge && (
              <>
                <div className="absolute inset-0 z-10" onClick={() => setSelectedEdgeId(null)} />
                <div className="absolute right-0 top-0 z-20 h-full w-72 border-l border-zinc-700 bg-zinc-900/95 p-4 backdrop-blur-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-zinc-200">关系详情</h3>
                    <button
                      className="rounded p-1 text-zinc-500 hover:text-zinc-300"
                      onClick={() => setSelectedEdgeId(null)}
                    >
                      <Trash2 className="h-4 w-4" style={{ display: 'none' }} />
                      <span className="text-xs">✕</span>
                    </button>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <span className="text-xs text-zinc-500">名称</span>
                      <p className="text-sm text-zinc-200 font-medium">{selectedEdge.name}</p>
                    </div>
                    {selectedEdge.description && (
                      <div>
                        <span className="text-xs text-zinc-500">描述</span>
                        <p className="text-sm text-zinc-400 mt-1">{selectedEdge.description}</p>
                      </div>
                    )}
                    <div>
                      <span className="text-xs text-zinc-500">端点</span>
                      {selectedEdge.endpoints.map((ep, i) => {
                        const srcCls = classes.find((c) => c.id === ep.sourceClassId)
                        const tgtCls = classes.find((c) => c.id === ep.targetClassId)
                        return (
                          <p key={i} className="text-sm text-zinc-300">
                            {srcCls?.label || srcCls?.name || ep.sourceClassId} → {tgtCls?.label || tgtCls?.name || ep.targetClassId}
                          </p>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* ========== 创建/编辑对话框 ========== */}
      <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent
          className="border-border bg-bg-secondary sm:max-w-[560px]"
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="text-text-primary">
              {isEdit ? '编辑实例' : '新建实例'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1 pl-1">
            <div className="space-y-1.5">
              <Label className="text-text-secondary text-xs">
                名称 <span className="text-accent-red">*</span>
              </Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：张三"
                className="border-border bg-bg-tertiary text-text-primary text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-text-secondary text-xs">描述</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="描述这个实例"
                className="min-h-[60px] border-border bg-bg-tertiary text-text-primary text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-text-secondary text-xs">
                所属类 <span className="text-accent-red">*</span>
              </Label>
              <Select value={classId} onValueChange={(v) => { setClassId(v); setPropValues({}) }} disabled={isEdit}>
                <SelectTrigger className="border-border bg-bg-tertiary text-text-primary text-sm h-9">
                  <SelectValue placeholder="选择类" />
                </SelectTrigger>
                <SelectContent className="border-border bg-bg-tertiary">
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.label || c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* 动态属性表单 */}
            {classBindings.length > 0 && (
              <div className="space-y-3">
                <Label className="text-text-secondary text-xs font-medium">属性值</Label>
                <div className="space-y-3 rounded-lg border border-border bg-bg-tertiary p-3">
                  {classBindings.map((binding) => (
                    <div key={binding.propId} className="space-y-1.5">
                      <Label className="text-text-secondary text-xs">
                        {binding.propName}
                        {binding.required && <span className="text-accent-red ml-1">*</span>}
                        <span className="text-text-muted ml-1.5 text-[10px]">
                          ({DATA_TYPE_LABELS[binding.dataType]})
                        </span>
                      </Label>
                      {renderPropertyInput(binding)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 关系 */}
            {classId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-text-secondary text-xs font-medium">关联关系</Label>
                  <Button variant="ghost" size="sm" className="h-6 gap-1 text-[10px] text-text-muted hover:text-text-secondary" onClick={addRelation}><Plus className="h-3 w-3" />添加</Button>
                </div>
                {tempRelations.map((tr) => {
                  const targetClassId = getRelationTargetClass(tr.relationId)
                  const targetInstances = instances.filter((i) => !targetClassId || i.classId === targetClassId)
                  return (
                    <div key={tr.key} className="flex items-center gap-2">
                      <Select value={tr.relationId} onValueChange={(v) => updateTempRelation(tr.key, { relationId: v, targetInstanceId: '' })}>
                        <SelectTrigger className="h-8 border-border bg-bg-tertiary text-text-primary text-xs flex-1"><SelectValue placeholder="选择关系" /></SelectTrigger>
                        <SelectContent className="border-border bg-bg-tertiary">{availableRelations.map((r) => (<SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>))}</SelectContent>
                      </Select>
                      <span className="text-text-muted text-xs">→</span>
                      <Select value={tr.targetInstanceId} onValueChange={(v) => updateTempRelation(tr.key, { targetInstanceId: v })}>
                        <SelectTrigger className="h-8 border-border bg-bg-tertiary text-text-primary text-xs flex-1"><SelectValue placeholder="目标实例" /></SelectTrigger>
                        <SelectContent className="border-border bg-bg-tertiary">{targetInstances.map((i) => (<SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>))}</SelectContent>
                      </Select>
                      <button onClick={() => removeTempRelation(tr.key)} className="rounded p-0.5 text-text-muted hover:text-accent-red shrink-0"><Trash2 className="h-3 w-3" /></button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              取消
            </Button>
            <Button
              className="bg-accent-purple hover:bg-accent-purple/90"
              onClick={handleSubmit}
              disabled={!name.trim() || !classId}
            >
              {isEdit ? '保存' : '创建'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========== 删除确认对话框 ========== */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="border-border bg-bg-secondary">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-text-primary">确认删除</AlertDialogTitle>
            <AlertDialogDescription className="text-text-muted">
              确定要删除实例「{instances.find((i) => i.id === deleteId)?.name}」吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-border bg-bg-tertiary text-text-secondary hover:bg-bg-hover">
              取消
            </AlertDialogCancel>
            <AlertDialogAction className="bg-accent-red hover:bg-accent-red/90" onClick={handleDelete}>
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========== 列表视图详情 Sheet ========== */}
      <Sheet open={!!viewId} onOpenChange={() => setViewId(null)}>
        <SheetContent className="flex flex-col border-l border-border bg-bg-secondary p-0 sm:max-w-[420px] top-14 h-[calc(100%-3.5rem)] [&>button]:hidden">
          <SheetHeader className="shrink-0 border-b border-border px-5 py-4">
            <SheetTitle className="text-base text-text-primary">{viewInst?.name}</SheetTitle>
            {viewInst?.description && <p className="mt-1 text-xs text-text-muted">{viewInst.description}</p>}
            <div className="mt-2 flex items-center gap-2">
              <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{viewInst ? getClassName(viewInst.classId) : ''}</Badge>
            </div>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {viewInst && (() => {
              const classProps = properties.filter((p) => p.bindings.some((b: any) => b.classId === viewInst.classId))
              return (
              <div className="space-y-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">属性值</span>
                <div className="space-y-1.5">
                  {classProps.map((prop) => {
                    const val = viewInst.properties[prop.id] ?? viewInst.properties[prop.name]
                    return (
                      <div key={prop.id} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs">
                        <span className="text-text-muted">{prop.name}</span>
                        <span className="text-text-primary ml-2 font-medium">{val != null ? String(val) : '—'}</span>
                        <Badge variant="outline" className="ml-2 border-border bg-bg-secondary text-[10px] text-text-muted">{DATA_TYPE_LABELS[prop.dataType as DataType]}</Badge>
                      </div>
                    )
                  })}
                </div>
              </div>
              )
            })()}
            {viewInst && viewInst.relations.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">关联关系</span>
                <div className="space-y-1.5">
                  {viewInst.relations.map((r, i) => {
                    const rel = relations.find((rel) => rel.id === r.relationId)
                    const target = instances.find((inst) => inst.id === r.targetInstanceId)
                    return (
                      <div key={i} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs">
                        <span className="text-accent-purple font-medium">{rel?.name || r.relationId}</span>
                        <span className="text-text-muted mx-1">→</span>
                        <span className="text-text-primary">{target?.name || r.targetInstanceId}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}