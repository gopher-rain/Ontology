import { useState, useRef, useEffect } from 'react'
import {
  BaseEdge,
  getBezierPath,
  EdgeLabelRenderer,
  useReactFlow,
  type EdgeProps,
} from 'reactflow'
import { useOntologyStore } from '@/store/ontologyStore'

export default function DraggableLabelEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  label,
  labelStyle,
  labelBgStyle,
  labelBgPadding,
  labelBgBorderRadius,
  selected,
}: EdgeProps) {
  const pendingLabelOffsets = useOntologyStore((s) => s.pendingLabelOffsets)
  const graphState = useOntologyStore((s) => s.graphState)
  const currentOntologyId = useOntologyStore((s) => s.currentOntologyId)
  const savedState = currentOntologyId ? graphState[currentOntologyId] : undefined
  const savedOffset = savedState?.labelOffsets?.[id] ?? 0.5

  // 当前展示的 offset，来自 store（pending > saved > 0.5）
  const storeOffset = pendingLabelOffsets?.[id] ?? savedOffset

  // 用 ref 跟踪最新的 offset，避免闭包过时
  const offsetRef = useRef(storeOffset)
  const [displayOffset, setDisplayOffset] = useState(storeOffset)
  const [isDragging, setIsDragging] = useState(false)
  const pathRef = useRef<SVGPathElement>(null)
  const { screenToFlowPosition } = useReactFlow()

  // storeOffset 变化时同步（非拖拽中）
  useEffect(() => {
    if (!isDragging) {
      offsetRef.current = storeOffset
      setDisplayOffset(storeOffset)
    }
  }, [storeOffset, isDragging])

  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  const getPointAtOffset = (t: number) => {
    if (!pathRef.current) return { x: (sourceX + targetX) / 2, y: (sourceY + targetY) / 2 }
    const length = pathRef.current.getTotalLength()
    const point = pathRef.current.getPointAtLength(t * length)
    return { x: point.x, y: point.y }
  }

  // 拖拽事件：稳定的 effect，无外部依赖
  useEffect(() => {
    if (!isDragging) return

    const handleMouseMove = (e: MouseEvent) => {
      if (!pathRef.current) return
      const flowPos = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      const length = pathRef.current.getTotalLength()

      let bestT = offsetRef.current
      let bestDist = Infinity
      for (let i = 0; i <= 100; i++) {
        const t = i / 100
        const point = pathRef.current.getPointAtLength(t * length)
        const dx = point.x - flowPos.x
        const dy = point.y - flowPos.y
        const dist = dx * dx + dy * dy
        if (dist < bestDist) {
          bestDist = dist
          bestT = t
        }
      }

      offsetRef.current = Math.max(0.05, Math.min(0.95, bestT))
      setDisplayOffset(offsetRef.current)
    }

    const handleMouseUp = () => {
      setIsDragging(false)
      const finalOffset = offsetRef.current
      setDisplayOffset(finalOffset)
      const prev = useOntologyStore.getState().pendingLabelOffsets || {}
      useOntologyStore.getState().setPendingLabelOffsets({ ...prev, [id]: finalOffset })
      useOntologyStore.getState().setDirty(true)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDragging, id, screenToFlowPosition])

  const labelPos = getPointAtOffset(displayOffset)

  if (!label) {
    return (
      <>
        <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
        <path ref={pathRef} d={edgePath} fill="none" stroke="none" strokeWidth={0} />
      </>
    )
  }

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
      <path ref={pathRef} d={edgePath} fill="none" stroke="none" strokeWidth={0} />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelPos.x}px, ${labelPos.y}px)`,
            pointerEvents: 'all',
            cursor: isDragging ? 'grabbing' : 'grab',
            userSelect: 'none',
          }}
          onMouseDown={(e) => {
            e.stopPropagation()
            e.preventDefault()
            offsetRef.current = pendingLabelOffsets?.[id] ?? savedOffset
            setIsDragging(true)
          }}
          className="nodrag nopan"
        >
          <div
            style={{
              background: labelBgStyle?.fill || '#1a1a24',
              opacity: labelBgStyle?.fillOpacity ?? 0.95,
              padding: labelBgPadding
                ? `${(labelBgPadding as [number, number])[1]}px ${(labelBgPadding as [number, number])[0]}px`
                : '4px 8px',
              borderRadius: labelBgBorderRadius || 6,
              display: 'inline-block',
              whiteSpace: 'nowrap',
              border: selected ? '1px solid #a78bfa' : '1px solid transparent',
              fontSize: 11,
              color: labelStyle?.fill || '#e4e4e7',
            }}
          >
            {label}
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
