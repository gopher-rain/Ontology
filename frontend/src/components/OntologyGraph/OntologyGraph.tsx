import { useEffect, useRef, useState, useCallback, useMemo, memo } from 'react'
import ReactFlow, {
  type Node,
  type Edge,
  type NodeChange,
  type NodeTypes,
  type EdgeTypes,
  type OnConnect,
  type OnReconnect,
  Controls,
  Background,
  MiniMap,
  useReactFlow,
  ConnectionMode,
} from 'reactflow'
import 'reactflow/dist/style.css'
import { OntologyGraphPanel } from './OntologyGraphPanel'
import { computeLayeredLayout, computeForceLayout, type LayoutEngineOptions } from './layout-engine'

// ==================== 类型定义 ====================

export interface DisplayOptions {
  showEdgeLabels: boolean
  showGrid: boolean
  showMiniMap: boolean
}

export interface InteractionCallbacks {
  onNodeClick?: (event: React.MouseEvent, node: Node) => void
  onNodeDoubleClick?: (event: React.MouseEvent, node: Node) => void
  onNodeContextMenu?: (event: React.MouseEvent, node: Node) => void
  onNodeMouseEnter?: (event: React.MouseEvent, node: Node) => void
  onNodeMouseLeave?: (event: React.MouseEvent, node: Node) => void
  onEdgeClick?: (event: React.MouseEvent, edge: Edge) => void
  onEdgeContextMenu?: (event: React.MouseEvent, edge: Edge) => void
  onEdgeMouseEnter?: (event: React.MouseEvent, edge: Edge) => void
  onEdgeMouseLeave?: (event: React.MouseEvent, edge: Edge) => void
  onPaneClick?: (event: React.MouseEvent) => void
  onPaneContextMenu?: (event: React.MouseEvent) => void
  onPaneMouseMove?: (event: React.MouseEvent) => void
  onConnect?: OnConnect
  onReconnect?: OnReconnect
  nodesConnectable?: boolean
  connectionMode?: ConnectionMode
  connectionRadius?: number
}

export interface PositionPersistence {
  saved?: Record<string, { x: number; y: number }>
  pending?: Record<string, { x: number; y: number }> | null
  onPersist?: (positions: Record<string, { x: number; y: number }>) => void
}

export interface OntologyGraphProps {
  nodes: Node[]
  edges: Edge[]
  nodeTypes: NodeTypes
  edgeTypes?: EdgeTypes

  // 布局
  layout: 'force' | 'layered'
  layoutSpacing: number
  layoutTrigger: number
  layoutDirection?: 'TB' | 'LR'
  nodeDimensions: { width: number; height: number }

  // 显示
  showEdgeLabels: boolean
  showGrid: boolean
  showMiniMap: boolean
  minimapNodeColor?: string | ((node: Node) => string)
  onDisplayOptionsChange?: (opts: Partial<DisplayOptions>) => void

  // 交互（可选）
  interactions?: InteractionCallbacks

  // 位置持久化（可选）
  positionPersistence?: PositionPersistence

  // 聚焦节点 ID
  focusNodeId?: string | null

  // 额外控制面板项
  extraPanelControls?: React.ReactNode

  // 边形状
  edgeShape?: 'bezier' | 'smoothstep' | 'straight'
  onEdgeShapeChange?: (shape: 'bezier' | 'smoothstep' | 'straight') => void

  // 边动画
  edgeAnimation?: 'static' | 'dynamic'
  onEdgeAnimationChange?: (mode: 'static' | 'dynamic') => void

  // 布局回调
  onLayoutChange?: (layout: 'force' | 'layered') => void
  layoutDirection?: 'TB' | 'LR'
  onLayoutDirectionChange?: (dir: 'TB' | 'LR') => void
  onLayoutSpacingChange?: (spacing: number) => void
  onLayoutSpacingCommit?: (spacing: number) => void
}

// ==================== 内部图组件 ====================

const GraphCanvas = memo(function GraphCanvas({
  nodes,
  edges,
  nodeTypes,
  edgeTypes,
  layout,
  layoutSpacing,
  layoutTrigger,
  layoutDirection = 'TB',
  nodeDimensions,
  showEdgeLabels,
  showGrid,
  showMiniMap,
  minimapNodeColor,
  interactions,
  positionPersistence,
  focusNodeId,
}: Omit<OntologyGraphProps, 'onDisplayOptionsChange' | 'onLayoutChange' | 'onLayoutSpacingChange' | 'extraPanelControls'>) {
  const { fitView } = useReactFlow()
  const [draggedPositions, setDraggedPositions] = useState<Map<string, { x: number; y: number }>>(new Map())
  const didInitialLayout = useRef(false)

  // 合并位置：dragged > pending > saved > base
  const layoutedNodes = useMemo<Node[]>(() => {
    if (nodes.length === 0) return []
    return nodes.map((n) => {
      const dragged = draggedPositions.get(n.id)
      const pending = positionPersistence?.pending?.[n.id]
      const saved = positionPersistence?.saved?.[n.id]
      const best = dragged || pending || saved || n.position
      return { ...n, position: best }
    })
  }, [nodes, draggedPositions, positionPersistence])

  const prevLayout = useRef(layout)
  const prevLayoutTrigger = useRef(layoutTrigger)

  // 布局计算
  useEffect(() => {
    if (nodes.length === 0) return

    // 仅当 layout/layoutTrigger 未变化（即初始加载）时，才检查是否跳过
    const layoutChanged = prevLayout.current !== layout || prevLayoutTrigger.current !== layoutTrigger
    prevLayout.current = layout
    prevLayoutTrigger.current = layoutTrigger

    const hasAllSavedPositions = positionPersistence?.saved && nodes.every((n) => positionPersistence.saved?.[n.id])

    if (!layoutChanged && hasAllSavedPositions) {
      return
    }

    // 非布局变更（如新增节点）：保留已有节点位置，仅对新节点使用 pending 或默认坐标
    if (!layoutChanged) {
      const saved = positionPersistence?.saved || {}
      const pending = positionPersistence?.pending || {}
      const newNodes = nodes.filter((n) => !saved[n.id] && !pending[n.id])
      if (newNodes.length > 0 || Object.keys(pending).length > 0) {
        const centerX = 400
        const centerY = 200
        const newPositions = { ...saved }
        newNodes.forEach((n, i) => {
          newPositions[n.id] = { x: centerX + i * 200, y: centerY + i * 80 }
        })
        // pending 位置（右键创建）优先
        Object.assign(newPositions, pending)
        setDraggedPositions(new Map(Object.entries(newPositions)))
        if (positionPersistence?.onPersist) {
          positionPersistence.onPersist(newPositions)
        }
        return
      }
    }

    const options: LayoutEngineOptions = {
      nodeWidth: nodeDimensions.width,
      nodeHeight: nodeDimensions.height,
      spacing: layoutSpacing,
      rankdir: layoutDirection,
    }

    const pos =
      layout === 'layered'
        ? computeLayeredLayout(nodes, edges, options)
        : computeForceLayout(nodes, edges, options)

    setDraggedPositions(new Map(Object.entries(pos)))
    if (positionPersistence?.onPersist) {
      positionPersistence.onPersist(pos)
    }
    setTimeout(() => fitView({ padding: 0.15, duration: 300 }), 50)
    // layoutSpacing 故意不在依赖数组中：拖拽滑块时仅更新显示值，重排由 onLayoutSpacingCommit 触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, layoutTrigger, nodes.length, edges.length])

  // 聚焦节点
  useEffect(() => {
    if (!focusNodeId) return
    const node = layoutedNodes.find((n) => n.id === focusNodeId)
    if (node) {
      setTimeout(() => fitView({ nodes: [node], padding: 0.5, duration: 300, maxZoom: 1.5 }), 100)
    }
  }, [focusNodeId])

  // 拖拽处理
  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const nodePositions: Record<string, { x: number; y: number }> = {}
      changes.forEach((change) => {
        if (change.type === 'position' && change.position) {
          setDraggedPositions((prev) => {
            const next = new Map(prev)
            next.set(change.id, change.position)
            return next
          })
          nodePositions[change.id] = change.position
        }
      })
      if (Object.keys(nodePositions).length > 0 && positionPersistence?.onPersist) {
        positionPersistence.onPersist(nodePositions)
      }
    },
    [positionPersistence],
  )

  const i = interactions

  return (
    <div className="h-full w-full bg-bg-hover relative">
      <ReactFlow
        nodes={layoutedNodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        style={{ background: 'var(--color-canvas)' }}
        onNodesChange={onNodesChange}
        onNodeClick={i?.onNodeClick}
        onNodeDoubleClick={i?.onNodeDoubleClick}
        onNodeContextMenu={i?.onNodeContextMenu}
        onNodeMouseEnter={i?.onNodeMouseEnter}
        onNodeMouseLeave={i?.onNodeMouseLeave}
        onEdgeClick={i?.onEdgeClick}
        onEdgeContextMenu={i?.onEdgeContextMenu}
        onEdgeMouseEnter={i?.onEdgeMouseEnter}
        onEdgeMouseLeave={i?.onEdgeMouseLeave}
        onPaneClick={i?.onPaneClick}
        onPaneContextMenu={i?.onPaneContextMenu}
        onPaneMouseMove={i?.onPaneMouseMove}
        onConnect={i?.onConnect}
        onReconnect={i?.onReconnect}
        nodesDraggable={true}
        nodesConnectable={i?.nodesConnectable ?? false}
        connectionMode={i?.connectionMode ?? ConnectionMode.Strict}
        connectionRadius={i?.connectionRadius ?? 20}
        elementsSelectable={true}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        proOptions={{ hideAttribution: true }}
        minZoom={0.1}
        maxZoom={2}
      >
        {showGrid && <Background variant="dots" color="var(--color-canvas-grid)" gap={16} size={1.5} />}
        {showMiniMap && (
          <MiniMap
            nodeColor={typeof minimapNodeColor === 'function' ? minimapNodeColor : typeof minimapNodeColor === 'string' ? () => minimapNodeColor : (n) => n.data?.color || 'var(--color-accent-purple)'}
            style={{ backgroundColor: 'var(--color-bg-tertiary)', width: 200, height: 120 }}
            maskColor="rgba(0,0,0,0.7)"
            className="!border-border !rounded-lg"
            pannable
            zoomable
          />
        )}
        <Controls
          className="[&>button]:!bg-bg-tertiary [&>button]:!border-border [&>button]:!text-text-secondary [&>button:hover]:!bg-bg-hover"
          showInteractive={false}
        />
      </ReactFlow>
    </div>
  )
})

// ==================== 导出组件 ====================

export function OntologyGraph({
  nodes,
  edges,
  nodeTypes,
  edgeTypes,
  layout,
  layoutSpacing,
  layoutTrigger,
  layoutDirection = 'TB',
  nodeDimensions,
  showEdgeLabels,
  showGrid,
  showMiniMap,
  minimapNodeColor,
  onDisplayOptionsChange,
  interactions,
  positionPersistence,
  focusNodeId,
  extraPanelControls,
  onLayoutChange,
  onLayoutDirectionChange,
  onLayoutSpacingChange,
  onLayoutSpacingCommit,
  edgeShape,
  onEdgeShapeChange,
  edgeAnimation,
  onEdgeAnimationChange,
}: OntologyGraphProps) {
  const [panelOpen, setPanelOpen] = useState(false)

  const closePanel = useCallback(() => setPanelOpen(false), [])

  // 包裹交互回调：点击节点或空白处时关闭控制面板
  const wrappedInteractions = useMemo(() => {
    if (!interactions) return interactions
    const w: InteractionCallbacks = { ...interactions }
    if (interactions.onNodeClick) {
      w.onNodeClick = (event, node) => {
        closePanel()
        interactions.onNodeClick!(event, node)
      }
    }
    if (interactions.onPaneClick) {
      w.onPaneClick = (event) => {
        closePanel()
        interactions.onPaneClick!(event)
      }
    }
    return w
  }, [interactions, closePanel])

  return (
    <>
      <GraphCanvas
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        layout={layout}
        layoutSpacing={layoutSpacing}
        layoutTrigger={layoutTrigger}
        nodeDimensions={nodeDimensions}
        showEdgeLabels={showEdgeLabels}
        showGrid={showGrid}
        showMiniMap={showMiniMap}
        minimapNodeColor={minimapNodeColor}
        interactions={wrappedInteractions}
        positionPersistence={positionPersistence}
        focusNodeId={focusNodeId}
      />
      <OntologyGraphPanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        layout={layout}
        onLayoutChange={onLayoutChange ?? (() => {})}
        layoutDirection={layoutDirection}
        onLayoutDirectionChange={onLayoutDirectionChange}
        spacing={layoutSpacing}
        onSpacingChange={onLayoutSpacingChange ?? (() => {})}
        onSpacingCommit={onLayoutSpacingCommit}
        showEdgeLabels={showEdgeLabels}
        onShowEdgeLabelsChange={(v) => onDisplayOptionsChange?.({ showEdgeLabels: v })}
        showGrid={showGrid}
        onShowGridChange={(v) => onDisplayOptionsChange?.({ showGrid: v })}
        showMiniMap={showMiniMap}
        onShowMiniMapChange={(v) => onDisplayOptionsChange?.({ showMiniMap: v })}
        extraControls={extraPanelControls}
        edgeShape={edgeShape}
        onEdgeShapeChange={onEdgeShapeChange}
        edgeAnimation={edgeAnimation}
        onEdgeAnimationChange={onEdgeAnimationChange}
      />
    </>
  )
}
