import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import {
  BaseEdge,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  EdgeLabelRenderer,
  useReactFlow,
  type EdgeProps,
} from 'reactflow'
import { useOntologyStore } from '@/store/ontologyStore'

type PathFn = typeof getBezierPath

const pathFns: Record<string, PathFn> = {
  bezier: getBezierPath,
  smoothstep: getSmoothStepPath,
  straight: getStraightPath,
}

function getPathFn(shape?: string): PathFn {
  return pathFns[shape || 'bezier'] || getBezierPath
}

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
  data,
}: EdgeProps) {
  const edgeShape = (data as any)?.edgeShape || 'bezier'
  const pathFn = getPathFn(edgeShape)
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

  // 当 SVG 路径元素挂载后，强制重新渲染以确保 label 使用正确的路径计算位置
  // 问题：首次渲染时 pathRef.current 可能为 null，导致 getPointAtOffset 返回默认中点位置
  // 解决：useLayoutEffect 在 ref 挂载后同步执行（浏览器绘制前），检测路径就绪后触发重渲染
  const [pathReady, setPathReady] = useState(false)
  useLayoutEffect(() => {
    if (pathRef.current && !pathReady) {
      setPathReady(true)
    }
    // 仅在边路径坐标变化时重置 pathReady 状态
  }, [sourceX, sourceY, targetX, targetY])

  // storeOffset 变化时同步（非拖拽中）
  useEffect(() => {
    if (!isDragging) {
      offsetRef.current = storeOffset
      setDisplayOffset(storeOffset)
    }
  }, [storeOffset, isDragging])

  const [edgePath] = pathFn({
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
              background: labelBgStyle?.fill || 'var(--color-bg-secondary)',
              opacity: labelBgStyle?.fillOpacity ?? 0.95,
              padding: labelBgPadding
                ? `${(labelBgPadding as [number, number])[1]}px ${(labelBgPadding as [number, number])[0]}px`
                : '4px 8px',
              borderRadius: labelBgBorderRadius || 6,
              display: 'inline-block',
              whiteSpace: 'nowrap',
              border: selected ? '1px solid var(--color-accent-purple)' : '1px solid transparent',
              fontSize: 11,
              color: labelStyle?.fill || 'var(--color-text-primary)',
            }}
          >
            {label}
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
