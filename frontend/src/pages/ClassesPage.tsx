import { useEffect, useRef, useCallback, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import ReactFlow, {
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  MarkerType,
  SmoothStepEdge,
  ConnectionMode,
  useReactFlow,
  ReactFlowProvider,
} from 'reactflow'
import 'reactflow/dist/style.css'
import { useOntologyStore } from '@/store/ontologyStore'
import { OntologyGraph } from '@/components/OntologyGraph'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Grid3X3, GitGraph, Plus, X, Calendar, Info, Pencil, Trash2, ChevronRight, ChevronDown } from 'lucide-react'
import { CreateClassDialog } from '@/components/CreateClassDialog'
import ClassNode from '@/components/ClassNode'
import DraggableLabelEdge from '@/components/DraggableLabelEdge'
import SelfLoopEdge from '@/components/SelfLoopEdge'
import SubclassEdge from '@/components/SubclassEdge'
import { getMockGraphState } from '@/lib/mock-data'
import { getIconComponentByName } from '@/lib/icon-utils'
import { useThemeColor } from '@/lib/utils'
import { DATA_TYPE_LABELS, RESTRICTION_TYPE_LABELS } from '@/types'
import type { RestrictionType } from '@/types'

const nodeTypes = { classNode: ClassNode }
const edgeTypes = { draggableLabel: DraggableLabelEdge, smoothstep: SmoothStepEdge, selfLoop: SelfLoopEdge, subclass: SubclassEdge }

/** 从 edge ID 解析出 relationId 和 endpoint 索引
 *  单端点: edgeId === relId, idx=0
 *  多端点: edgeId === relId-0, relId-1, ...
 */
function parseEdgeId(edgeId: string, relations: Relation[]): { rel: Relation; epIdx: number } | null {
  const rel = relations.find((r) => {
    if (r.id === edgeId) return true
    // relId-N 格式：前缀匹配 + 数字后缀
    if (edgeId.startsWith(r.id + '-') && /^\d+$/.test(edgeId.slice(r.id.length + 1))) return true
    return false
  })
  if (!rel) return null
  if (rel.id === edgeId) return { rel, epIdx: 0 }
  const idx = parseInt(edgeId.slice(rel.id.length + 1), 10)
  return { rel, epIdx: idx }
}

// Handle 类型转换：target → source
function toSourceHandle(h: string): string {
  if (h.includes('bottom-tgt-')) return h.replace('bottom-tgt-', 'bottom-')
  if (h.startsWith('top-') && !h.includes('-src')) return h.replace('top-', 'top-src-')
  if (h.includes('right-tgt-')) return h.replace('right-tgt-', 'right-src-')
  if (h.includes('left-tgt-')) return h.replace('left-tgt-', 'left-src-')
  return h
}

// Handle 类型转换：source → target
function toTargetHandle(h: string): string {
  if (h.includes('bottom-') && !h.includes('-tgt')) return h.replace('bottom-', 'bottom-tgt-')
  if (h.includes('top-src-')) return h.replace('top-src-', 'top-')
  if (h.includes('right-src-')) return h.replace('right-src-', 'right-tgt-')
  if (h.includes('left-src-')) return h.replace('left-src-', 'left-tgt-')
  return h
}

function GraphView({ showEdgeLabels, setShowEdgeLabels, showGrid, setShowGrid, showMiniMap, setShowMiniMap, onNodeDoubleClick, onCreateClass, layoutTrigger, setLayoutTrigger, layoutDirection, onLayoutDirectionChange, layoutSpacing, setLayoutSpacing, onViewDetail, onCloseDetail, exploreMode, setExploreMode, onPaneClick: onPaneClickProp, edgeAnimation, onEdgeAnimationChange }: { showEdgeLabels: boolean; setShowEdgeLabels: (v: boolean) => void; showGrid: boolean; setShowGrid: (v: boolean) => void; showMiniMap: boolean; setShowMiniMap: (v: boolean) => void; onNodeDoubleClick: (nodeId: string) => void; onCreateClass: (x: number, y: number) => void; layoutTrigger: number; setLayoutTrigger: (v: number | ((prev: number) => number)) => void; layoutDirection?: 'TB' | 'LR'; onLayoutDirectionChange?: (v: 'TB' | 'LR') => void; layoutSpacing: number; setLayoutSpacing: (v: number) => void; onViewDetail: (nodeId: string) => void; onCloseDetail: () => void; exploreMode: boolean; setExploreMode: (v: boolean) => void; onPaneClick?: () => void; edgeAnimation: 'static' | 'dynamic'; onEdgeAnimationChange: (v: 'static' | 'dynamic') => void }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const { screenToFlowPosition } = useReactFlow()
  const themeColor = useThemeColor()
  const [tooltip, setTooltip] = useState<{ nodeId?: string; edgeId?: string; x: number; y: number } | null>(null)
  const hoveredNodeRef = useRef<string | null>(null)
  const [pendingConnection, setPendingConnection] = useState<{ source: string; target: string; sourceHandle?: string; targetHandle?: string } | null>(null)
  const [pendingRelId, setPendingRelId] = useState('')
  const [editingEdge, setEditingEdge] = useState<string | null>(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null) // 正在编辑的边 ID
  const [editRelationForm, setEditRelationForm] = useState({ sourceClassId: '', targetClassId: '' })
  const [editingEndpointIdx, setEditingEndpointIdx] = useState<number>(0) // 正在编辑的端点索引
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; type: 'node' | 'edge' | 'pane'; id?: string } | null>(null)

  const deleteRelation = useOntologyStore((s) => s.deleteRelation)
  const deleteClass = useOntologyStore((s) => s.deleteClass)
  const updateRelation = useOntologyStore((s) => s.updateRelation)
  const updateGraphState = useOntologyStore((s) => s.updateGraphState)
  const setPendingNodePositions = useOntologyStore((s) => s.setPendingNodePositions)
  const setPendingEdgeHandles = useOntologyStore((s) => s.setPendingEdgeHandles)
  const setPendingLabelOffsets = useOntologyStore((s) => s.setPendingLabelOffsets)
  const pendingNodePositions = useOntologyStore((s) => s.pendingNodePositions)
  const pendingEdgeHandles = useOntologyStore((s) => s.pendingEdgeHandles)
  const pendingLabelOffsets = useOntologyStore((s) => s.pendingLabelOffsets)
  const graphState = useOntologyStore((s) => s.graphState)
  const currentOntologyId = useOntologyStore((s) => s.currentOntologyId)

  const classes = useOntologyStore((s) => s.classes)
  const relations = useOntologyStore((s) => s.relations)
  const properties = useOntologyStore((s) => s.properties)
  const layout = useOntologyStore((s) => s.classGraphLayout)
  const setLayout = useOntologyStore((s) => s.setClassGraphLayout)
  const edgeShape = useOntologyStore((s) => s.classEdgeShape)
  const setEdgeShape = useOntologyStore((s) => s.setClassEdgeShape)
  const searchQuery = useOntologyStore((s) => s.classSearchQuery)
  const setSearchQuery = useOntologyStore((s) => s.setClassSearchQuery)
  const selectedClassId = useOntologyStore((s) => s.selectedClassId)
  const selectClass = useOntologyStore((s) => s.selectClass)

  const filteredClasses = useMemo(() => {
    if (!searchQuery.trim()) return classes
    const q = searchQuery.toLowerCase()
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.label && c.label.toLowerCase().includes(q)),
    )
  }, [classes, searchQuery])

  // 探索模式下展示全部类（不受搜索过滤影响），否则用搜索过滤结果
  const graphClasses = useMemo(() => {
    return exploreMode ? classes : filteredClasses
  }, [exploreMode, classes, filteredClasses])

  // 探索模式：计算与选中节点直接关联的节点
  const exploreNodes = useMemo(() => {
    if (!exploreMode || !selectedClassId) return null
    const connected = new Set<string>()
    connected.add(selectedClassId)
    relations.forEach((r) => {
      r.endpoints.forEach((ep) => {
        if (ep.sourceClassId === selectedClassId) connected.add(ep.targetClassId)
        if (ep.targetClassId === selectedClassId) connected.add(ep.sourceClassId)
      })
    })
    return connected
  }, [exploreMode, selectedClassId, relations])

  const rfEdges = useMemo<Edge[]>(() => {
    const relationEdges = relations.flatMap((r) =>
      r.endpoints
        .filter(
          (ep) =>
            graphClasses.some((c) => c.id === ep.sourceClassId) &&
            graphClasses.some((c) => c.id === ep.targetClassId),
        )
        .map((ep, idx) => {
          const sourceClass = graphClasses.find((c) => c.id === ep.sourceClassId)
          const color = themeColor(sourceClass?.iconColor || 'var(--color-accent-purple)')
          const edgeId = r.endpoints.length > 1 ? `${r.id}-${idx}` : r.id
          return {
            id: edgeId,
            source: ep.sourceClassId,
            target: ep.targetClassId,
            label: showEdgeLabels ? (exploreNodes && !(exploreNodes.has(ep.sourceClassId) && exploreNodes.has(ep.targetClassId)) ? undefined : r.name) : undefined,
            type: 'draggableLabel',
            reconnectable: true,
            style: { stroke: color, strokeWidth: 1.5, opacity: 0.6 },
            markerEnd: { type: MarkerType.ArrowClosed, color },
            labelStyle: { fill: 'var(--color-text-primary)', fontSize: 11, fontWeight: 400 },
            labelBgStyle: { fill: 'var(--color-bg-secondary)', fillOpacity: 0.95 },
            labelBgPadding: [8, 4] as [number, number],
            labelBgBorderRadius: 6,
            data: { edgeShape },
          }
        }),
    )

    const subClassOfEdges = graphClasses
      .filter((c) => c.parentClassId && graphClasses.some((fc) => fc.id === c.parentClassId))
      .map((c) => ({
        id: `subclass-${c.id}`,
        source: c.id,
        target: c.parentClassId!,
        type: 'subclass',
        data: { edgeShape },
        style: { stroke: 'var(--color-text-muted)', strokeWidth: 1.5, strokeDasharray: '6,4' },
        markerEnd: { type: MarkerType.Arrow, color: 'var(--color-text-muted)', width: 20, height: 20 },
        selectable: false,
        reconnectable: false,
      }))

    const all = [...relationEdges, ...subClassOfEdges]
    return all
  }, [relations, graphClasses, showEdgeLabels, exploreNodes, edgeShape, themeColor])

  const baseNodes = useMemo<Node[]>(() => {
    const saved = currentOntologyId ? graphState[currentOntologyId] : undefined
    const savedPositions = saved?.[layout] as Record<string, { x: number; y: number }> | undefined
    return graphClasses.map((c) => ({
      id: c.id,
      type: 'classNode',
      data: {
        label: c.label || c.name,
        name: c.name,
        description: c.description,
        icon: c.icon || 'Box',
        color: themeColor(c.iconColor || 'var(--color-accent-purple)'),
        isDeprecated: c.isDeprecated,
        borderStyle: c.borderStyle,
        properties: properties.filter((p) => p.bindings.some((b: any) => b.classId === c.id)),
        highlighted: c.id === selectedClassId && exploreMode,
      },
      position: savedPositions?.[c.id] ?? { x: 0, y: 0 },
    }))
  }, [graphClasses, properties, graphState, currentOntologyId, layout, selectedClassId, exploreMode, themeColor])

  const layoutedNodes = useMemo<Node[]>(() => {
    if (baseNodes.length === 0) return []
    return baseNodes.map((n) => ({
      ...n,
      selected: n.id === selectedClassId,
      style: exploreNodes && !exploreNodes.has(n.id) ? { opacity: 0.15, filter: 'grayscale(1)' } : undefined,
    }))
  }, [baseNodes, selectedClassId, exploreNodes])

  const rfEdgesWithHandles = useMemo<Edge[]>(() => {
    const saved = currentOntologyId ? graphState[currentOntologyId] : undefined
    return rfEdges.map((edge) => {
      const pendingHandle = pendingEdgeHandles?.[edge.id]
      const savedHandle = saved?.edgeHandles[edge.id]
      const handle = pendingHandle || savedHandle
      const dimmed = exploreNodes && !(exploreNodes.has(edge.source) && exploreNodes.has(edge.target))
      const isSelfLoop = edge.source === edge.target
      const base = isSelfLoop
        ? { ...edge, type: 'selfLoop', zIndex: 1000, sourceHandle: handle?.sourceHandle || 'right-src-80', targetHandle: handle?.targetHandle || 'top-90' }
        : handle
          ? { ...edge, sourceHandle: handle.sourceHandle, targetHandle: handle.targetHandle }
          : { ...edge, sourceHandle: 'bottom-50', targetHandle: 'top-50' }
      if (dimmed) {
        return { ...base, style: { ...base.style, opacity: 0.08 }, animated: false }
      }
      return { ...base, animated: edgeAnimation === 'dynamic' && !edge.id.startsWith('subclass-') }
    })
  }, [rfEdges, graphState, currentOntologyId, pendingEdgeHandles, exploreNodes, edgeAnimation])

  // 初始加载：仅当没有任何已保存状态时才从 mock 生成布局
  useEffect(() => {
    if (!currentOntologyId || baseNodes.length === 0) return
    const saved = graphState[currentOntologyId]
    // 已有的图状态（来自 API 或 localStorage）优先，只对完全空白的情况做初始化
    const hasNodePositions = saved?.[layout] && Object.keys(saved[layout]!).length > 0
    if (hasNodePositions) return
    const mockState = getMockGraphState(currentOntologyId)
    updateGraphState(currentOntologyId, {
      layered: mockState.layered,
      force: mockState.force,
      edgeHandles: saved?.edgeHandles && Object.keys(saved.edgeHandles).length > 0
        ? undefined
        : mockState.edgeHandles,
    })
  }, [currentOntologyId, baseNodes.length])

  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      const isSelect = node.id !== selectedClassId
      selectClass(isSelect ? node.id : null)
      setExploreMode(isSelect)
      if (isSelect) {
        const cls = classes.find((c) => c.id === node.id)
        setSearchQuery(cls?.label || cls?.name || node.id)
      } else {
        setSearchQuery('')
      }
    },
    [selectedClassId, selectClass, setExploreMode, classes, setSearchQuery],
  )

  const onEdgeClick = useCallback((_event: React.MouseEvent, edge: Edge) => {
    // 单击边仅高亮，详情走右键
  }, [])

  const selectedEdge = useMemo(() => {
    if (!selectedEdgeId) return null
    const parsed = parseEdgeId(selectedEdgeId, relations)
    if (!parsed) return null
    const { rel, epIdx } = parsed
    const ep = rel.endpoints[epIdx] || rel.endpoints[0]
    const sourceCls = classes.find((c) => c.id === ep.sourceClassId)
    const targetCls = classes.find((c) => c.id === ep.targetClassId)
    return { ...rel, sourceName: sourceCls?.label || sourceCls?.name || ep.sourceClassId, targetName: targetCls?.label || targetCls?.name || ep.targetClassId }
  }, [selectedEdgeId, relations, classes])

  const onPaneClick = useCallback(() => {
    selectClass(null)
    setExploreMode(false)
    setSearchQuery('')
    setContextMenu(null)
    onPaneClickProp?.()
  }, [selectClass, setExploreMode, setSearchQuery, onPaneClickProp])

  const onNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: Node) => {
      event.preventDefault()
      setContextMenu({ x: event.clientX, y: event.clientY, type: 'node', id: node.id })
    },
    [],
  )

  const onEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: Edge) => {
      event.preventDefault()
      if (edge.id.startsWith('subclass-')) return
      setContextMenu({ x: event.clientX, y: event.clientY, type: 'edge', id: edge.id })
    },
    [],
  )

  const onPaneContextMenu = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault()
      setContextMenu({ x: event.clientX, y: event.clientY, type: 'pane' })
    },
    [],
  )

  const handleContextMenuAction = useCallback((action: string) => {
    if (!contextMenu) return
    if (contextMenu.type === 'pane') {
      if (action === 'create') {
        const flowPos = screenToFlowPosition({ x: contextMenu.x, y: contextMenu.y })
        onCreateClass(flowPos.x, flowPos.y)
      }
      setContextMenu(null)
      return
    }
    if (contextMenu.type === 'node') {
      if (action === 'view') {
        onViewDetail(contextMenu.id!)
      } else if (action === 'edit') {
        onNodeDoubleClick(contextMenu.id)
      } else {
        deleteClass(contextMenu.id)
        selectClass(null)
        onCloseDetail()
      }
    } else {
      const parsed = parseEdgeId(contextMenu.id!, relations)
      if (!parsed) { setContextMenu(null); return }
      const { rel, epIdx } = parsed
      if (action === 'view') {
        setSelectedEdgeId(contextMenu.id!)
      } else if (action === 'edit') {
        const ep = rel.endpoints[epIdx] || rel.endpoints[0]
        setEditingEdge(rel.id)
        setEditingEndpointIdx(epIdx)
        setEditRelationForm({ sourceClassId: ep.sourceClassId, targetClassId: ep.targetClassId })
      } else {
        // 仅删除该端点（边），不删除整个关系
        const newEndpoints = rel.endpoints.filter((_, i) => i !== epIdx)
        if (newEndpoints.length === 0) {
          deleteRelation(rel.id)
        } else {
          updateRelation(rel.id, { endpoints: newEndpoints })
        }
      }
    }
    setContextMenu(null)
  }, [contextMenu, deleteClass, deleteRelation, updateRelation, selectClass, onNodeDoubleClick, relations])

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

  const onNodeMouseEnter = useCallback((_event: React.MouseEvent, node: Node) => {
    hoveredNodeRef.current = node.id
    setTooltip({ nodeId: node.id, x: _event.clientX + 12, y: _event.clientY + 12 })
  }, [])

  const onEdgeMouseEnter = useCallback((_event: React.MouseEvent, edge: Edge) => {
    if (edge.id.startsWith('subclass-')) return
    setTooltip({ edgeId: edge.id, x: _event.clientX + 12, y: _event.clientY + 12 })
  }, [])

  const onNodeMouseLeave = useCallback(() => {
    hoveredNodeRef.current = null
    setTooltip(null)
  }, [])

  const onConnect = useCallback((connection: Connection) => {
    if (connection.source && connection.target) {
      setPendingConnection({
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle || 'bottom-50',
        targetHandle: connection.targetHandle || 'top-50',
      })
      setPendingRelId('')
    }
  }, [])

  const handleUpdateRelation = useCallback(() => {
    if (!editingEdge || !editRelationForm.sourceClassId || !editRelationForm.targetClassId) return
    const state = useOntologyStore.getState()
    const rel = state.relations.find((r) => r.id === editingEdge)
    if (!rel) return
    const ep = rel.endpoints[editingEndpointIdx]
    if (!ep || (ep.sourceClassId === editRelationForm.sourceClassId && ep.targetClassId === editRelationForm.targetClassId)) {
      setEditingEdge(null)
      return
    }
    const newEndpoints = [...rel.endpoints]
    newEndpoints[editingEndpointIdx] = { sourceClassId: editRelationForm.sourceClassId, targetClassId: editRelationForm.targetClassId }
    updateRelation(editingEdge, { endpoints: newEndpoints })
    setEditingEdge(null)
  }, [editingEdge, editRelationForm, updateRelation, editingEndpointIdx])

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      if (!newConnection.source || !newConnection.target) return

      const sourceChanged = newConnection.source !== oldEdge.source
      const targetChanged = newConnection.target !== oldEdge.target
      const handleChanged =
        newConnection.sourceHandle !== oldEdge.sourceHandle ||
        newConnection.targetHandle !== oldEdge.targetHandle

      if (!sourceChanged && !targetChanged && !handleChanged) return

      const state = useOntologyStore.getState()
      const isSelfLoop = newConnection.source === newConnection.target
      const newSourceHandle = toSourceHandle(newConnection.sourceHandle || oldEdge.sourceHandle || 'bottom-50')
      const newTargetHandle = toTargetHandle(newConnection.targetHandle || oldEdge.targetHandle || 'top-50')
      // 注意：自循环的 type 由 rfEdgesWithHandles 根据 source===target 统一处理，这里不硬编码 handle

      if (sourceChanged || targetChanged) {
        const parsed = parseEdgeId(oldEdge.id, state.relations)
        if (parsed) {
          const { rel, epIdx } = parsed
          const newEndpoints = [...rel.endpoints]
          newEndpoints[epIdx] = { sourceClassId: newConnection.source, targetClassId: newConnection.target }
          updateRelation(rel.id, { endpoints: newEndpoints })
        }
      }

      // 更新 pending handle
      const prev = state.pendingEdgeHandles || {}
      if (isSelfLoop && !sourceChanged && !targetChanged) {
        // 自循环边两端在同一节点上，只更新实际被拖动的那个 handle 端点
        const existing = prev[oldEdge.id] || { sourceHandle: oldEdge.sourceHandle || 'bottom-50', targetHandle: oldEdge.targetHandle || 'top-50' }
        const srcChanged = newConnection.sourceHandle !== oldEdge.sourceHandle
        const tgtChanged = newConnection.targetHandle !== oldEdge.targetHandle
        setPendingEdgeHandles({
          ...prev,
          [oldEdge.id]: {
            sourceHandle: srcChanged ? newSourceHandle : existing.sourceHandle,
            targetHandle: tgtChanged ? newTargetHandle : existing.targetHandle,
          },
        })
      } else {
        setPendingEdgeHandles({ ...prev, [oldEdge.id]: { sourceHandle: newSourceHandle, targetHandle: newTargetHandle } })
      }
      state.setDirty(true)
    },
    [updateRelation],
  )

  const handleConfirmRelation = () => {
    const pc = pendingConnection
    if (!pc || !pendingRelId) return
    const state = useOntologyStore.getState()
    const rel = state.relations.find((r) => r.id === pendingRelId)
    if (!rel) return
    const newIdx = rel.endpoints.length
    const newEndpoints = [...rel.endpoints, { sourceClassId: pc.source, targetClassId: pc.target }]
    updateRelation(pendingRelId, { endpoints: newEndpoints })
    const edgeId = newEndpoints.length > 1 ? `${pendingRelId}-${newIdx}` : pendingRelId
    const prev = useOntologyStore.getState().pendingEdgeHandles || {}
    setPendingEdgeHandles({ ...prev, [edgeId]: { sourceHandle: pc.sourceHandle || 'bottom-50', targetHandle: pc.targetHandle || 'top-50' } })
    setPendingConnection(null)
    setPendingRelId('')
  }

  const tooltipData = useMemo(() => {
    if (!tooltip) return null
    if (tooltip.nodeId) {
      const cls = classes.find((c) => c.id === tooltip.nodeId)
      if (!cls) return null
      return {
        type: 'node' as const,
        name: cls.name,
        label: cls.label,
        description: cls.description,
        propertyCount: properties.filter((p) => p.bindings.some((b: any) => b.classId === cls.id)).length,
      }
    }
    if (tooltip.edgeId) {
      const parsed = parseEdgeId(tooltip.edgeId, relations)
      if (!parsed) return null
      const { rel, epIdx } = parsed
      const ep = rel.endpoints[epIdx] || rel.endpoints[0]
      const sourceCls = classes.find((c) => c.id === ep.sourceClassId)
      const targetCls = classes.find((c) => c.id === ep.targetClassId)
      return {
        type: 'edge' as const,
        name: rel.name,
        description: rel.description,
        source: sourceCls?.label || sourceCls?.name || ep.sourceClassId,
        target: targetCls?.label || targetCls?.name || ep.targetClassId,
      }
    }
    return null
  }, [tooltip, classes, properties, relations])

  const interactions = useMemo(() => ({
    onNodeClick,
    onNodeContextMenu,
    onNodeMouseEnter,
    onNodeMouseLeave,
    onPaneMouseMove,
    onPaneClick,
    onPaneContextMenu,
    onConnect,
    onEdgeClick: onEdgeClick as any,
    onEdgeMouseEnter,
    onEdgeMouseLeave,
    onEdgeContextMenu,
    onReconnect,
    nodesConnectable: true,
    connectionMode: ConnectionMode.Loose,
    connectionRadius: 30,
  }), [onNodeClick, onNodeContextMenu, onNodeMouseEnter, onNodeMouseLeave, onPaneMouseMove, onPaneClick, onPaneContextMenu, onConnect, onEdgeClick, onEdgeMouseEnter, onEdgeMouseLeave, onEdgeContextMenu, onReconnect])

  const positionPersistence = useMemo(() => ({
    saved: currentOntologyId ? graphState[currentOntologyId]?.[layout] : undefined,
    pending: pendingNodePositions,
    onPersist: setPendingNodePositions,
  }), [currentOntologyId, graphState, layout, pendingNodePositions])

  return (
    <div ref={containerRef} className="flex-1 bg-bg-hover relative">
      <OntologyGraph
        nodes={layoutedNodes}
        edges={rfEdgesWithHandles}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        layout={layout}
        layoutDirection={layoutDirection}
        onLayoutDirectionChange={onLayoutDirectionChange}
        layoutSpacing={layoutSpacing}
        layoutTrigger={layoutTrigger}
        nodeDimensions={{ width: 160, height: 44 }}
        showEdgeLabels={showEdgeLabels}
        showGrid={showGrid}
        showMiniMap={showMiniMap}
        interactions={interactions}
        positionPersistence={positionPersistence}
        focusNodeId={selectedClassId}
        onLayoutChange={(l) => { setLayout(l); setLayoutTrigger((v) => v + 1) }}
        onLayoutSpacingChange={setLayoutSpacing}
        onLayoutSpacingCommit={() => setLayoutTrigger((v) => v + 1)}
        edgeShape={edgeShape}
        onEdgeShapeChange={setEdgeShape}
        edgeAnimation={edgeAnimation}
        onEdgeAnimationChange={onEdgeAnimationChange}
        onDisplayOptionsChange={(opts) => {
          if (opts.showEdgeLabels !== undefined) setShowEdgeLabels(opts.showEdgeLabels)
          if (opts.showGrid !== undefined) setShowGrid(opts.showGrid)
          if (opts.showMiniMap !== undefined) setShowMiniMap(opts.showMiniMap)
        }}
      />
      {tooltip && tooltipData && (
        <div
          className="fixed z-[9999] pointer-events-none rounded-lg border border-border bg-bg-secondary/95 p-2.5 shadow-lg backdrop-blur-sm"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <div className="flex flex-col gap-1 max-w-48">
            <span className="font-semibold text-xs text-text-primary">
              {tooltipData.name}
              {tooltipData.type === 'node' && tooltipData.label && tooltipData.label !== tooltipData.name && (
                <span className="text-text-secondary"> ({tooltipData.label})</span>
              )}
            </span>
            {tooltipData.type === 'edge' && (
              <span className="text-[10px] text-text-muted">
                {tooltipData.source} → {tooltipData.target}
              </span>
            )}
            {tooltipData.description && (
              <p className="text-[10px] text-text-secondary leading-relaxed line-clamp-3">{tooltipData.description}</p>
            )}
            {tooltipData.type === 'node' && tooltipData.propertyCount > 0 && (
              <span className="text-[10px] text-text-muted">{tooltipData.propertyCount} 个属性</span>
            )}
          </div>
        </div>
      )}
      {pendingConnection && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50" onClick={() => setPendingConnection(null)}>
          <div className="w-80 rounded-xl border border-border bg-bg-secondary p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-text-primary mb-4">添加关系端点</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-text-secondary mb-1 block">选择关系</label>
                <select
                  autoFocus
                  className="w-full rounded-lg border border-border bg-bg-tertiary px-3 py-2 text-xs text-text-primary outline-none focus:border-accent-purple"
                  value={pendingRelId}
                  onChange={(e) => setPendingRelId(e.target.value)}
                >
                  <option value="">-- 请选择 --</option>
                  {relations.length === 0 ? (
                    <option value="" disabled>暂无关系，请先在 Relations 页面创建</option>
                  ) : (
                    relations.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))
                  )}
                </select>
              </div>
              <p className="text-[10px] text-text-muted">
                将 {classes.find((c) => c.id === pendingConnection.source)?.label || pendingConnection.source} → {classes.find((c) => c.id === pendingConnection.target)?.label || pendingConnection.target} 添加为端点
              </p>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button
                className="rounded-lg border border-border bg-bg-tertiary px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-hover"
                onClick={() => setPendingConnection(null)}
              >
                取消
              </button>
              <button
                className="rounded-lg bg-accent-purple px-3 py-1.5 text-xs text-white hover:bg-accent-purple/90 disabled:opacity-50"
                disabled={!pendingRelId}
                onClick={handleConfirmRelation}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 编辑关系端点弹窗 */}
      {editingEdge && (() => {
        const rel = relations.find((r) => r.id === editingEdge || editingEdge.startsWith(r.id + '-'))
        return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50" onClick={() => setEditingEdge(null)}>
          <div className="w-80 rounded-xl border border-border bg-bg-secondary p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-text-primary mb-4 flex items-center justify-between">
              <span>编辑端点 <span className="text-accent-purple">{rel?.name || ''}</span></span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-text-muted hover:text-text-secondary"
                onClick={() => setEditingEdge(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </h3>
            {rel?.description && <p className="text-[10px] text-text-muted mb-3">{rel.description}</p>}
            <div className="space-y-3">
              <div>
                <label className="text-xs text-text-secondary mb-1 block">源节点</label>
                <select
                  autoFocus
                  className="w-full rounded-lg border border-border bg-bg-tertiary px-3 py-2 text-xs text-text-primary outline-none focus:border-accent-purple"
                  value={editRelationForm.sourceClassId}
                  onChange={(e) => setEditRelationForm((f) => ({ ...f, sourceClassId: e.target.value }))}
                >
                  <option value="">-- 选择源类 --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.label || c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-text-secondary mb-1 block">目标节点</label>
                <select
                  className="w-full rounded-lg border border-border bg-bg-tertiary px-3 py-2 text-xs text-text-primary outline-none focus:border-accent-purple"
                  value={editRelationForm.targetClassId}
                  onChange={(e) => setEditRelationForm((f) => ({ ...f, targetClassId: e.target.value }))}
                >
                  <option value="">-- 选择目标类 --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.label || c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button
                className="rounded-lg border border-border bg-bg-tertiary px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-hover"
                onClick={() => setEditingEdge(null)}
              >
                取消
              </button>
              <button
                className="rounded-lg bg-accent-purple px-3 py-1.5 text-xs text-white hover:bg-accent-purple/90 disabled:opacity-50"
                disabled={!editRelationForm.sourceClassId || !editRelationForm.targetClassId}
                onClick={handleUpdateRelation}
              >
                确定
              </button>
            </div>
          </div>
        </div>
        )
      })()}

      {/* 右键菜单 */}
      {contextMenu && (
        <div
          className="fixed z-[10000] rounded-lg border border-border bg-bg-tertiary p-2 shadow-xl"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={() => setContextMenu(null)}
        >
          {contextMenu.type === 'pane' ? (
            <button
              className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-hover"
              onClick={() => handleContextMenuAction('create')}
            >
              <Plus className="h-3.5 w-3.5" />
              创建 Class
            </button>
          ) : (
            <>
              <button
                className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-hover"
                onClick={() => handleContextMenuAction('view')}
              >
                <Info className="h-3.5 w-3.5" />
                查看
              </button>
              <button
                className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-hover"
                onClick={() => handleContextMenuAction('edit')}
              >
                <Pencil className="h-3.5 w-3.5" />
                编辑
              </button>
              <button
                className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-accent-red hover:bg-bg-hover"
                onClick={() => handleContextMenuAction('delete')}
              >
                <Trash2 className="h-3.5 w-3.5" />
                删除
              </button>
            </>
          )}
        </div>
      )}

      {/* 边详情面板 */}
      {selectedEdge && (
        <>
          <div className="absolute inset-0 z-10" onClick={() => setSelectedEdgeId(null)} />
          <div className="absolute right-0 top-0 z-20 h-full w-72 border-l border-border bg-bg-secondary/95 p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-primary">关系详情</h3>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-text-muted hover:text-text-secondary"
              onClick={() => setSelectedEdgeId(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="space-y-4">
            <div>
              <span className="text-xs text-text-muted">名称</span>
              <p className="text-sm text-text-primary font-medium">{selectedEdge.name}</p>
            </div>
            {selectedEdge.description && (
              <div>
                <span className="text-xs text-text-muted">描述</span>
                <p className="text-sm text-text-secondary mt-1">{selectedEdge.description}</p>
              </div>
            )}
            <div>
              <span className="text-xs text-text-muted">方向</span>
              <p className="text-sm text-text-secondary">{selectedEdge.sourceName} → {selectedEdge.targetName}</p>
            </div>
            {selectedEdge.inverseRelationId && (
              <div>
                <span className="text-xs text-text-muted">反向关系 (Inverse Of)</span>
                <p className="text-sm text-text-secondary mt-1">
                  {relations.find((r) => r.id === selectedEdge.inverseRelationId)?.name || selectedEdge.inverseRelationId}
                </p>
              </div>
            )}
          </div>
          </div>
        </>
      )}
    </div>
  )
}

import { useSidebar } from '@/components/ui/sidebar'

// ---- 主页面组件 ----
export default function ClassesPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)
  const classes = useOntologyStore((s) => s.classes)
  const properties = useOntologyStore((s) => s.properties)
  const relations = useOntologyStore((s) => s.relations)
  const deleteClass = useOntologyStore((s) => s.deleteClass)
  const ontologies = useOntologyStore((s) => s.ontologies)
  const currentOntology = ontologies.find((o) => o.id === id)
  const layout = useOntologyStore((s) => s.classGraphLayout)
  const layoutDirection = useOntologyStore((s) => s.layoutDirection)
  const setLayoutDirection = useOntologyStore((s) => s.setLayoutDirection)
  const setLayout = useOntologyStore((s) => s.setClassGraphLayout)
  const layoutSpacing = useOntologyStore((s) => s.layoutSpacing)
  const setLayoutSpacing = useOntologyStore((s) => s.setLayoutSpacing)
  const searchQuery = useOntologyStore((s) => s.classSearchQuery)
  const setSearchQuery = useOntologyStore((s) => s.setClassSearchQuery)
  const selectedClassId = useOntologyStore((s) => s.selectedClassId)
  const selectClass = useOntologyStore((s) => s.selectClass)
  const { setOpen: setSidebarOpen } = useSidebar()
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [newClassPosition, setNewClassPosition] = useState<{ x: number; y: number } | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingClassId, setEditingClassId] = useState<string | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const showEdgeLabels = useOntologyStore((s) => s.classShowEdgeLabels)
  const setShowEdgeLabels = useOntologyStore((s) => s.setClassShowEdgeLabels)
  const showGrid = useOntologyStore((s) => s.classShowGrid)
  const setShowGrid = useOntologyStore((s) => s.setClassShowGrid)
  const showMiniMap = useOntologyStore((s) => s.classShowMiniMap)
  const setShowMiniMap = useOntologyStore((s) => s.setClassShowMiniMap)
  const [detailClassId, setDetailClassId] = useState<string | null>(null)
  const classViewMode = useOntologyStore((s) => s.classViewMode)
  const exploreMode = useOntologyStore((s) => s.classGraphExploreMode)
  const setExploreMode = useOntologyStore((s) => s.setClassGraphExploreMode)
  const [layoutTrigger, setLayoutTrigger] = useState(0)
  const [collapsedClasses, setCollapsedClasses] = useState<Set<string>>(new Set())
  const [edgeAnimation, setEdgeAnimation] = useState<'static' | 'dynamic'>('static')

  const filteredClasses = useMemo(() => {
    if (!searchQuery.trim()) return classes
    const q = searchQuery.toLowerCase()
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.label && c.label.toLowerCase().includes(q)),
    )
  }, [classes, searchQuery])

  const handleDeleteClass = () => {
    if (selectedClassId) {
      deleteClass(selectedClassId)
      selectClass(null)
      setDeleteDialogOpen(false)
    }
  }

  useEffect(() => {
    if (id) selectOntologyFromApi(id)
  }, [id, selectOntologyFromApi])

  // 右键创建 Class 时，监听新类出现并保存位置
  const prevClassesLenRef = useRef(classes.length)
  useEffect(() => {
    if (newClassPosition && classes.length > prevClassesLenRef.current) {
      const newClass = classes[classes.length - 1]
      useOntologyStore.getState().setPendingNodePositions({ [newClass.id]: newClassPosition })
      setNewClassPosition(null)
    }
    prevClassesLenRef.current = classes.length
  }, [classes.length, newClassPosition])

  const selectedClass = classes.find((c) => c.id === detailClassId)

  if (classes.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-text-muted">
        <p>No classes defined for this ontology.</p>
        <Button
          className="gap-1.5 bg-accent-purple hover:bg-accent-purple/90"
          onClick={() => setCreateDialogOpen(true)}
        >
          <Plus className="h-4 w-4" />
          Create First Class
        </Button>
        <CreateClassDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} />
      </div>
    )
  }

  return (
    <div className="relative flex h-full">
      {/* 搜索结果计数 */}
      {searchQuery && (
        <div className="absolute left-4 top-4 z-10">
          <p className="text-[10px] text-text-muted">
            {filteredClasses.length} / {classes.length}
          </p>
        </div>
      )}

      {classViewMode === 'list' ? (
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-xs text-text-muted">名称</TableHead>
                <TableHead className="text-xs text-text-muted">描述</TableHead>
                <TableHead className="text-xs text-text-muted w-24">属性</TableHead>
                <TableHead className="text-right text-xs text-text-muted w-[80px]">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(function buildTreeRows() {
                const roots = filteredClasses.filter((c) => !c.parentClassId)
                const children = filteredClasses.filter((c) => c.parentClassId)
                const getChildren = (parentId: string) => children.filter((c) => c.parentClassId === parentId)
                const rows: { cls: typeof filteredClasses[0]; depth: number }[] = []
                const walk = (items: typeof filteredClasses, depth: number) => {
                  items.forEach((cls) => {
                    rows.push({ cls, depth })
                    const hasChildren = getChildren(cls.id).length > 0
                    if (hasChildren && !collapsedClasses.has(cls.id)) {
                      walk(getChildren(cls.id), depth + 1)
                    }
                  })
                }
                walk(roots, 0)
                return rows.map(({ cls, depth }) => {
                  const IconComp = getIconComponentByName(cls.icon || 'Box')
                  const propCount = properties.filter((p) => p.bindings.some((b: any) => b.classId === cls.id)).length
                  const hasChildren = getChildren(cls.id).length > 0
                  return (
                    <TableRow key={cls.id} className="border-border hover:bg-bg-hover cursor-pointer" onClick={() => { selectClass(cls.id); setExploreMode(true); setDetailClassId(cls.id) }}>
                      <TableCell>
                        <div className="flex items-center gap-1.5" style={{ paddingLeft: `${depth * 20}px` }}>
                          {hasChildren ? (
                            <span
                              onClick={(e) => { e.stopPropagation(); setCollapsedClasses((prev) => { const next = new Set(prev); if (next.has(cls.id)) next.delete(cls.id); else next.add(cls.id); return next }) }}
                              className="rounded p-0.5 text-text-muted hover:text-text-secondary shrink-0 cursor-pointer"
                            >
                              {collapsedClasses.has(cls.id) ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            </span>
                          ) : <div className="w-4 shrink-0" />}
                          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-purple/15 text-xs text-accent-purple shrink-0">
                            {IconComp ? <IconComp className="h-3.5 w-3.5" /> : null}
                          </div>
                          <div className="min-w-0">
                            <span className="text-sm font-medium text-text-primary">{cls.label || cls.name}</span>
                            {cls.label && cls.name && <span className="text-xs text-text-muted ml-2 font-mono">{cls.name}</span>}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-text-secondary max-w-[260px] truncate">{cls.description || '—'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted">{propCount}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-text-primary" onClick={(e) => { e.stopPropagation(); setEditingClassId(cls.id); setEditDialogOpen(true) }}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-accent-red" onClick={(e) => { e.stopPropagation(); selectClass(cls.id); setDeleteDialogOpen(true) }}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              })()}
              {filteredClasses.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-20 text-center text-text-muted">
                    {searchQuery ? '未找到匹配的类' : '暂无类'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ReactFlowProvider>
          <GraphView showEdgeLabels={showEdgeLabels} setShowEdgeLabels={setShowEdgeLabels} showGrid={showGrid} setShowGrid={setShowGrid} showMiniMap={showMiniMap} setShowMiniMap={setShowMiniMap} onNodeDoubleClick={(nodeId) => { setEditingClassId(nodeId); setEditDialogOpen(true) }} onCreateClass={(x, y) => { setNewClassPosition({ x, y }); setCreateDialogOpen(true) }} layoutTrigger={layoutTrigger} setLayoutTrigger={setLayoutTrigger} layoutDirection={layoutDirection} onLayoutDirectionChange={setLayoutDirection} layoutSpacing={layoutSpacing} setLayoutSpacing={setLayoutSpacing} onViewDetail={(nodeId) => { selectClass(nodeId); setDetailClassId(nodeId) }} onCloseDetail={() => setDetailClassId(null)} exploreMode={exploreMode} setExploreMode={setExploreMode} edgeAnimation={edgeAnimation} onEdgeAnimationChange={setEdgeAnimation} />
        </ReactFlowProvider>
      )}

      {/* 详情侧边栏 */}
      <Sheet open={!!detailClassId} onOpenChange={() => setDetailClassId(null)}>
        <SheetContent className="flex flex-col border-l border-border bg-bg-secondary p-0 sm:max-w-[400px] top-14 h-[calc(100%-3.5rem)] [&>button]:hidden">
          {/* 头部 */}
          <div className="shrink-0 border-b border-border px-5 py-4">
            <div className="flex items-start justify-between">
              <div className="min-w-0 flex-1">
                <SheetTitle className="flex items-center gap-2 text-base text-text-primary">
                  {(() => {
                    const IconComp = getIconComponentByName(selectedClass?.icon || 'Box')
                    return IconComp ? <IconComp size={20} strokeWidth={1.5} color={selectedClass?.iconColor} /> : null
                  })()}
                  <span className="truncate">{selectedClass?.label || selectedClass?.name}</span>
                </SheetTitle>
                {selectedClass?.label && (
                  <p className="mt-0.5 font-mono text-xs text-text-muted">{selectedClass.name}</p>
                )}
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {selectedClass?.isDeprecated && (
                <Badge variant="outline" className="border-accent-red/30 bg-accent-red/10 text-accent-red text-[10px]">
                  已废弃
                </Badge>
              )}
            </div>
          </div>

          {/* 可滚动内容 */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            <p className="text-sm text-text-secondary">{selectedClass?.description}</p>

            {selectedClass?.versionInfo && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="gap-1.5 border-border bg-bg-tertiary text-text-secondary">
                  <Info className="h-3 w-3" />
                  v{selectedClass.versionInfo}
                </Badge>
              </div>
            )}

            <Separator className="bg-border" />

            {/* 层级关系 */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">层级关系</h4>

              {selectedClass?.parentClassId && (
                <div className="space-y-1">
                  <span className="text-xs text-text-muted">父类</span>
                  <div className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs">
                    <span className="flex items-center gap-1.5 text-text-primary">
                      {(() => {
                        const parentCls = classes.find((c) => c.id === selectedClass.parentClassId)
                        const IconComp = getIconComponentByName(parentCls?.icon || 'Box')
                        return IconComp ? <IconComp size={14} strokeWidth={1.5} color={parentCls?.iconColor} /> : null
                      })()}
                      {classes.find((c) => c.id === selectedClass.parentClassId)?.label ||
                        classes.find((c) => c.id === selectedClass.parentClassId)?.name}
                    </span>
                  </div>
                </div>
              )}

              {!selectedClass?.parentClassId && (
                <p className="text-xs text-text-muted">暂无层级关系定义</p>
              )}

              {classes.filter((c) => c.parentClassId === selectedClass?.id).length > 0 && (
                <div className="space-y-1">
                  <span className="text-xs text-text-muted">子类</span>
                  <div className="flex flex-wrap gap-1.5">
                    {classes.filter((c) => c.parentClassId === selectedClass?.id).map((child) => {
                      const IconComp = getIconComponentByName(child.icon || 'Box')
                      return (
                        <Badge key={child.id} variant="outline" className="gap-1 border-border bg-bg-tertiary text-[10px] text-text-secondary">
                          {IconComp ? <IconComp size={10} strokeWidth={1.5} color={child.iconColor} /> : null}
                          {child.label || child.name}
                        </Badge>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            <Separator className="bg-border" />

            {/* 属性（字段） */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">属性（字段）</h4>
                <span className="text-[10px] text-text-muted">
                  {properties.filter((p) => p.bindings.some((b: any) => b.classId === selectedClass?.id)).length} 个
                </span>
              </div>

              {properties.filter((p) => p.bindings.some((b: any) => b.classId === selectedClass?.id)).length > 0 ? (
                <div className="space-y-1.5">
                  {properties
                    .filter((p) => p.bindings.some((b: any) => b.classId === selectedClass?.id))
                    .map((p) => {
                      const binding = p.bindings.find((b: any) => b.classId === selectedClass?.id)
                      const c = binding?.constraints
                      return (
                      <div key={p.id} className="rounded-lg border border-border bg-bg-tertiary p-2.5">
                        <div className="flex items-center justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-medium text-text-primary">{p.name}</span>
                              {binding?.required && <span className="text-[10px] text-accent-red">*必填</span>}
                              {binding?.defaultValue && <span className="text-[10px] text-text-muted">={binding.defaultValue}</span>}
                            </div>
                            {p.description && (
                              <p className="mt-0.5 truncate text-[10px] text-text-muted">{p.description}</p>
                            )}
                          </div>
                          <Badge variant="outline" className="ml-2 shrink-0 border-border bg-bg-secondary text-[10px] text-text-secondary">
                            {DATA_TYPE_LABELS[p.dataType as keyof typeof DATA_TYPE_LABELS] || p.dataType}
                          </Badge>
                        </div>
                        {c && Object.keys(c).length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {c.minLength != null && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最小长度: {c.minLength}</span>)}
                            {c.maxLength != null && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最大长度: {c.maxLength}</span>)}
                            {c.pattern && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">模式: {c.pattern}</span>)}
                            {c.minValue != null && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最小值: {c.minValue}</span>)}
                            {c.maxValue != null && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最大值: {c.maxValue}</span>)}
                            {c.minDate && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最早: {c.minDate}</span>)}
                            {c.maxDate && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最晚: {c.maxDate}</span>)}
                            {c.enumValues && c.enumValues.length > 0 && (<span className="inline-flex items-center rounded border border-accent-purple/30 bg-accent-purple/10 px-1.5 py-0.5 text-[9px] text-accent-purple">{c.enumValues.join(' / ')}</span>)}
                          </div>
                        )}
                      </div>
                    )})}
                </div>
              ) : (
                <p className="text-xs text-text-muted">暂无属性定义</p>
              )}
            </div>

            <Separator className="bg-border" />

            {/* 相关关系 */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">相关关系</h4>
              {relations
                .filter((r) => r.endpoints.some((ep) => ep.sourceClassId === selectedClass?.id || ep.targetClassId === selectedClass?.id))
                .flatMap((r) =>
                  r.endpoints
                    .filter((ep) => ep.sourceClassId === selectedClass?.id || ep.targetClassId === selectedClass?.id)
                    .map((ep, idx) => {
                      const sourceClass = classes.find((c) => c.id === ep.sourceClassId)
                      const targetClass = classes.find((c) => c.id === ep.targetClassId)
                      return (
                        <div key={r.endpoints.length > 1 ? `${r.id}-${idx}` : r.id} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs">
                          <div className="font-medium text-text-primary">{r.name}</div>
                          <div className="mt-1 text-text-muted">
                            {sourceClass?.name} → {targetClass?.name}
                          </div>
                        </div>
                      )
                    }),
                )}
              {relations.filter(
                (r) => r.endpoints.some((ep) => ep.sourceClassId === selectedClass?.id || ep.targetClassId === selectedClass?.id)
              ).length === 0 && <p className="text-xs text-text-muted">暂无相关关系</p>}
            </div>

            <Separator className="bg-border" />

            {/* 类级约束（从关系端点推导） */}
            {(() => {
              const sourceRestrictions = relations.flatMap((rel) =>
                rel.endpoints
                  .filter((ep) => ep.sourceClassId === selectedClass?.id && ep.restrictions && ep.restrictions.length > 0)
                  .map((ep) => ({ rel, ep }))
              )
              return (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">类级约束</h4>
                <span className="text-[10px] text-text-muted">
                  {sourceRestrictions.reduce((sum, { ep }) => sum + (ep.restrictions?.length || 0), 0)} 条
                </span>
              </div>

              {sourceRestrictions.length > 0 ? (
                <div className="space-y-1.5">
                  {sourceRestrictions.map(({ rel, ep }) =>
                    (ep.restrictions || []).map((r) => {
                      const targetCls = classes.find((c) => c.id === ep.targetClassId)
                      return (
                      <div key={r.id} className="rounded-lg border border-border bg-bg-tertiary p-2.5">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="border-accent-purple/30 bg-accent-purple/10 text-[10px] text-accent-purple">
                            {RESTRICTION_TYPE_LABELS[r.type]}
                          </Badge>
                          <span className="text-xs text-text-primary">{rel.name}</span>
                        </div>
                        <div className="mt-1 text-[10px] text-text-muted">
                          {(r.type === 'someValuesFrom' || r.type === 'allValuesFrom') && (
                            <span>→ {targetCls?.label || targetCls?.name || ep.targetClassId}</span>
                          )}
                          {(r.type === 'minCardinality' || r.type === 'maxCardinality' || r.type === 'exactCardinality') && r.cardinality != null && (
                            <span>基数: {r.cardinality}</span>
                          )}
                          {r.type === 'hasValue' && r.value && (
                            <span>值: {r.value}</span>
                          )}
                        </div>
                      </div>
                      )
                    })
                  )}
                </div>
              ) : (
                <p className="text-xs text-text-muted">暂无约束定义</p>
              )}
            </div>
              )
            })()}

            <Separator className="bg-border" />

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">类互斥 (Disjoint With)</h4>
              {selectedClass?.disjointClassIds && selectedClass.disjointClassIds.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedClass.disjointClassIds.map((cid) => {
                    const disjointCls = classes.find((c) => c.id === cid)
                    return (
                      <Badge key={cid} variant="outline" className="border-accent-orange/30 bg-accent-orange/10 text-[10px] text-accent-orange">
                        {disjointCls?.label || disjointCls?.name || cid}
                      </Badge>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-text-muted">暂无</p>
              )}
            </div>
            <Separator className="bg-border" />

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">类等价 (Equivalent Class)</h4>
              {selectedClass?.equivalentClassIds && selectedClass.equivalentClassIds.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedClass.equivalentClassIds.map((cid) => {
                    const eqCls = classes.find((c) => c.id === cid)
                    return (
                      <Badge key={cid} variant="outline" className="border-accent-purple/30 bg-accent-purple/10 text-[10px] text-accent-purple">
                        {eqCls?.label || eqCls?.name || cid}
                      </Badge>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-text-muted">暂无</p>
              )}
            </div>
            <Separator className="bg-border" />

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">键约束 (Has Key)</h4>
              {selectedClass?.hasKey && selectedClass.hasKey.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedClass.hasKey.map((pid) => {
                    const prop = properties.find((p) => p.id === pid)
                    return (
                      <Badge key={pid} variant="outline" className="border-accent-blue/30 bg-accent-blue/10 text-[10px] text-accent-blue">
                        {prop?.name || pid}
                      </Badge>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-text-muted">暂无</p>
              )}
            </div>
            <Separator className="bg-border" />

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">互斥并集 (Disjoint Union)</h4>
              {selectedClass?.disjointUnionOf && selectedClass.disjointUnionOf.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedClass.disjointUnionOf.map((cid) => {
                    const childCls = classes.find((c) => c.id === cid)
                    return (
                      <Badge key={cid} variant="outline" className="border-accent-green/30 bg-accent-green/10 text-[10px] text-accent-green">
                        {childCls?.label || childCls?.name || cid}
                      </Badge>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-text-muted">暂无</p>
              )}
            </div>
            <Separator className="bg-border" />

            {(selectedClass?.seeAlso || selectedClass?.createdAt) && (
              <>
                <Separator className="bg-border" />
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">元数据</h4>
                  {selectedClass?.seeAlso && (
                    <div className="text-xs">
                      <span className="text-text-muted">参见：</span>
                      <span className="text-text-secondary">{selectedClass.seeAlso}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-4 text-xs text-text-muted">
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      <span>创建：{selectedClass?.createdAt}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      <span>更新：{selectedClass?.updatedAt}</span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <CreateClassDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} />

      <CreateClassDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        classId={editingClassId}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="border-border bg-bg-secondary">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-text-primary">确认删除</AlertDialogTitle>
            <AlertDialogDescription className="text-text-muted">
              确定要删除类「{selectedClass?.label || selectedClass?.name}」吗？
              此操作不可撤销，相关的关系和属性引用也会受到影响。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-border bg-bg-tertiary text-text-secondary hover:bg-bg-hover">
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-accent-red hover:bg-accent-red/90"
              onClick={handleDeleteClass}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}