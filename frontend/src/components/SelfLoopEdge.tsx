import { BaseEdge, EdgeLabelRenderer, type EdgeProps } from 'reactflow'

/**
 * 自环边：从节点右侧绕出再回到右侧，形成环形
 * 路径渲染在 EdgeLabelRenderer 层（高于节点），避免被节点遮挡
 */
export default function SelfLoopEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  sourceHandleId,
  targetHandleId,
  style = {},
  markerEnd,
  label,
  labelStyle,
  labelBgStyle,
  labelBgPadding,
  labelBgBorderRadius,
}: EdgeProps) {
  const r = 18

  // 自环路径：右侧出 → 向右上弧线 → 回右侧
  const loopPath = [
    `M ${sourceX},${sourceY}`,
    `C ${sourceX + r * 2},${sourceY - r * 1.5}`,
    `  ${sourceX + r * 2},${sourceY + r * 1.5}`,
    `  ${sourceX},${sourceY}`,
  ].join(' ')

  const labelX = sourceX + r * 2.5
  const labelY = sourceY

  return (
    <>
      <BaseEdge
        id={id}
        path={loopPath}
        sourceX={sourceX}
        sourceY={sourceY}
        targetX={targetX}
        targetY={targetY}
        sourcePosition={sourcePosition}
        targetPosition={targetPosition}
        sourceHandleId={sourceHandleId}
        targetHandleId={targetHandleId}
        style={{ ...style, opacity: 0 }}
        markerEnd={markerEnd}
      />
      <EdgeLabelRenderer>
        <svg
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 1000,
          }}
        >
          <defs>
            <marker
              id={`selfloop-arrow-${id}`}
              viewBox="0 0 10 10"
              refX={8}
              refY={5}
              markerWidth={6}
              markerHeight={6}
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={style.stroke || 'var(--color-accent-purple)'} />
            </marker>
          </defs>
          <path
            d={loopPath}
            fill="none"
            stroke={style.stroke || 'var(--color-accent-purple)'}
            strokeWidth={style.strokeWidth || 1.5}
            strokeDasharray={style.strokeDasharray}
            markerEnd={`url(#selfloop-arrow-${id})`}
          />
        </svg>
        {label && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
              whiteSpace: 'nowrap',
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
                fontSize: 11,
                color: labelStyle?.fill || 'var(--color-text-primary)',
              }}
            >
              {label}
            </div>
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  )
}