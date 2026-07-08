import { memo } from 'react'
import { Handle, Position, type NodeProps } from 'reactflow'
import { getIconComponentByName } from '@/lib/icon-utils'

// 上下 5 个，左右 5 个
const TOP_BOTTOM_POSITIONS = [20, 35, 50, 65, 80, 90]
const LEFT_RIGHT_POSITIONS = [20, 35, 50, 65, 80]

// 四个方向的 Handle 配置
const HANDLE_SIDES = [
  { type: 'source' as const, position: Position.Bottom, idPrefix: 'bottom', positions: TOP_BOTTOM_POSITIONS },
  { type: 'target' as const, position: Position.Bottom, idPrefix: 'bottom-tgt', positions: TOP_BOTTOM_POSITIONS },
  { type: 'source' as const, position: Position.Top, idPrefix: 'top-src', positions: TOP_BOTTOM_POSITIONS },
  { type: 'target' as const, position: Position.Top, idPrefix: 'top', positions: TOP_BOTTOM_POSITIONS },
  { type: 'source' as const, position: Position.Right, idPrefix: 'right-src', positions: LEFT_RIGHT_POSITIONS },
  { type: 'target' as const, position: Position.Right, idPrefix: 'right-tgt', positions: LEFT_RIGHT_POSITIONS },
  { type: 'source' as const, position: Position.Left, idPrefix: 'left-src', positions: LEFT_RIGHT_POSITIONS },
  { type: 'target' as const, position: Position.Left, idPrefix: 'left-tgt', positions: LEFT_RIGHT_POSITIONS },
]

function ClassNode({ data, selected }: NodeProps) {
  const IconComp = getIconComponentByName(data.icon || 'Box')
  const color = data.color || '#a78bfa'
  const isDeprecated = data.isDeprecated
  const highlighted = data.highlighted as boolean | undefined

  return (
    <div
      className={`relative flex items-center rounded-xl border-2 px-3 transition-all duration-200 ${
        isDeprecated ? 'opacity-50' : ''
      }`}
      style={{
        width: 120,
        minHeight: 50,
        gap: '5px',
        backgroundColor: highlighted ? `${color}33` : '#1a1a24',
        borderColor: highlighted ? `${color}cc` : color,
        borderStyle: highlighted ? 'solid' : (data.borderStyle || 'solid'),
        boxShadow: selected
          ? `0 0 30px ${color}66, 0 8px 24px rgba(0,0,0,0.4)`
          : `0 0 15px ${color}33, 0 4px 12px rgba(0,0,0,0.3)`,
      }}
    >
      {/* 四边均匀分布的 Handle，全部不可见 */}
      {HANDLE_SIDES.flatMap((side) =>
        side.positions.map((pct) => {
          const isConnectHandle = (side.type === 'source' && side.position === Position.Bottom && pct === 50) ||
            (side.type === 'target' && side.position === Position.Top && pct === 50)
          return (
            <Handle
              key={`${side.idPrefix}-${pct}`}
              type={side.type}
              position={side.position}
              id={`${side.idPrefix}-${pct}`}
              isConnectable={true}
              isConnectableStart={side.type === 'source'}
              style={{
                [side.position === Position.Bottom || side.position === Position.Top ? 'left' : 'top']: `${pct}%`,
                opacity: isConnectHandle ? 0.7 : 0,
                background: isConnectHandle ? color : 'transparent',
                border: isConnectHandle ? '2px solid #1a1a24' : 'none',
                width: isConnectHandle ? 10 : 10,
                height: isConnectHandle ? 10 : 10,
                cursor: side.type === 'source' && isConnectHandle ? 'crosshair' : undefined,
              }}
            />
          )
        })
      )}

      <div className="shrink-0 flex items-center justify-center">
        {IconComp && <IconComp size={22} strokeWidth={1.8} color={color} />}
      </div>

      <div
        className={`text-sm font-semibold text-slate-100 ${
          isDeprecated ? 'line-through' : ''
        }`}
        style={{
          fontSize: '11px',
          wordBreak: 'break-word',
          whiteSpace: 'normal',
          overflowWrap: 'break-word',
          flex: 1,
          lineHeight: 1.3,
        }}
      >
        {data.label}
      </div>
    </div>
  )
}

export default memo(ClassNode)
