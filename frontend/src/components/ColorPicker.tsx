import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

const presetColors = [
  '#a78bfa', '#60a5fa', '#34d399', '#fbbf24',
  '#f87171', '#f472b6', '#22d3ee', '#94a3b8',
  '#a855f7', '#3b82f6', '#22c55e', '#eab308',
  '#ef4444', '#ec4899', '#06b6d4', '#6b7280',
  '#8b5cf6', '#2563eb', '#059669', '#d97706',
]

interface Props {
  value: string
  onChange: (color: string) => void
}

export function ColorPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <div
        className="flex h-9 w-9 cursor-pointer items-center justify-center hover:bg-bg-hover rounded"
        onClick={() => setOpen(true)}
      >
        <div className="h-5 w-5 rounded-sm border border-zinc-600" style={{ backgroundColor: value }} />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-[5px] border-border bg-bg-secondary sm:max-w-[320px]">
          <DialogHeader>
            <DialogTitle className="text-text-primary text-sm">选择颜色</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-10 gap-1">
              {presetColors.map((c) => (
                <button
                  key={c}
                  onClick={() => { onChange(c); setOpen(false) }}
                  className={`h-6 w-6 rounded border transition-transform hover:scale-110 ${value === c ? 'ring-2 ring-white ring-offset-1 ring-offset-zinc-800' : 'border-zinc-600'}`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted">自定义</span>
              <input
                type="color"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="h-6 w-6 cursor-pointer rounded border border-border bg-transparent"
              />
              <Input
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="h-6 flex-1 border-border bg-bg-tertiary font-mono text-xs text-text-primary"
                placeholder="#a78bfa"
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}