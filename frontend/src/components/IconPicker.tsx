import { useState, useMemo } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { lucideIcons } from '@/lib/lucide-icons'
import * as LucideIcons from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useThemeColor } from '@/lib/utils'

interface IconPickerProps {
  value: string
  color?: string
  onChange: (value: string) => void
  onColorChange?: (color: string) => void
}

function getIconComponent(name: string): LucideIcon | undefined {
  return (LucideIcons as Record<string, LucideIcon>)[name]
}

function IconPreview({ name, color, size = 20 }: { name: string; color?: string; size?: number }) {
  const IconComponent = getIconComponent(name)
  if (!IconComponent) return null
  return <IconComponent size={size} strokeWidth={1.5} color={color} />
}

export function IconPicker({ value, color = '#a78bfa', onChange, onColorChange }: IconPickerProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [open, setOpen] = useState(false)
  const themeColor = useThemeColor()
  const displayColor = themeColor(color)

  const filteredIcons = useMemo(() => {
    if (!searchQuery.trim()) return lucideIcons
    const q = searchQuery.toLowerCase()
    return lucideIcons.filter((icon) =>
      icon.name.toLowerCase().includes(q) ||
      icon.keywords.some((k) => k.toLowerCase().includes(q))
    )
  }, [searchQuery])

  const handleSelect = (name: string) => {
    onChange(name)
    setOpen(false)
    setSearchQuery('')
  }

  return (
    <>
      <div
        className="flex h-9 w-9 cursor-pointer items-center justify-center hover:bg-bg-hover rounded"
        onClick={() => setOpen(true)}
      >
        <IconPreview name={value} color={displayColor} size={22} />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-[5px] border-border bg-bg-secondary sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-text-primary text-sm">选择图标</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <Input
                placeholder="搜索图标..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 border-border bg-bg-tertiary pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted"
                autoFocus
              />
            </div>
            <div className="grid max-h-[260px] grid-cols-8 gap-1 overflow-y-auto py-2 pl-1 pr-3">
              {filteredIcons.map((icon) => (
                <button
                  key={icon.name}
                  onClick={() => handleSelect(icon.name)}
                  className={`flex h-10 w-10 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary ${
                    value === icon.name ? 'bg-accent-purple/20 text-accent-purple ring-1 ring-accent-purple' : ''
                  }`}
                  style={value === icon.name ? { color } : undefined}
                  title={icon.name}
                >
                  <IconPreview name={icon.name} color={value === icon.name ? color : undefined} size={18} />
                </button>
              ))}
            </div>
            {filteredIcons.length === 0 && (
              <div className="py-8 text-center text-xs text-text-muted">
                没有找到匹配的图标
              </div>
            )}
            <div className="text-[10px] text-text-muted">
              共 {filteredIcons.length} 个图标
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
