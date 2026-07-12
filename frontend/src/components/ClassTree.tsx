import { useState, useCallback } from 'react'
import { ChevronRight, ChevronDown, Box } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { getIconComponentByName } from '@/lib/icon-utils'

interface ClassTreeNode {
  id: string
  name: string
  label?: string
  icon?: string
  iconColor?: string
  children?: ClassTreeNode[]
  [key: string]: any
}

interface ClassTreeProps {
  nodes: ClassTreeNode[]
  selectedId?: string | null
  onSelect: (node: ClassTreeNode) => void
  badge?: (node: ClassTreeNode) => { text: string; count?: number } | null
  indent?: number
  className?: string
}

export function ClassTree({ nodes, selectedId, onSelect, badge, indent = 16, className }: ClassTreeProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const toggleCollapse = useCallback((e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    setCollapsed(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const renderTree = (items: ClassTreeNode[], depth: number = 0): React.ReactNode[] => {
    return items.flatMap((node) => {
      const IconComp = getIconComponentByName(node.icon) || Box
      const isSelected = selectedId === node.id
      const hasChildren = node.children && node.children.length > 0
      const isCollapsed = collapsed.has(node.id)
      const badgeInfo = badge?.(node)
      const result = [
        <div
          key={node.id}
          className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] transition-colors ${isSelected ? 'bg-accent-blue/15 text-accent-blue' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
          style={{ paddingLeft: `${8 + depth * indent}px` }}
        >
          {hasChildren ? (
            <button
              onClick={(e) => toggleCollapse(e, node.id)}
              className="rounded p-0.5 text-text-muted hover:text-text-secondary shrink-0 cursor-pointer"
            >
              {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          ) : <div className="w-4 shrink-0" />}
          <button
            onClick={() => onSelect(node)}
            className="flex flex-1 items-center gap-2 min-w-0 cursor-pointer"
          >
            <div className={`flex h-5 w-5 items-center justify-center rounded text-[10px] shrink-0 ${isSelected ? 'bg-accent-blue/20' : 'bg-bg-tertiary'}`}>
              <IconComp className="h-3 w-3" style={{ color: node.iconColor }} />
            </div>
            <span className="flex-1 text-left truncate">{node.label || node.name}</span>
            {badgeInfo && (
              <Badge variant="outline" className="border-border bg-bg-tertiary text-[9px] text-text-muted">
                {badgeInfo.text}
              </Badge>
            )}
          </button>
        </div>,
      ]
      if (hasChildren && !isCollapsed) {
        result.push(...renderTree(node.children, depth + 1))
      }
      return result
    })
  }

  return (
    <div className={className}>
      {renderTree(nodes)}
    </div>
  )
}