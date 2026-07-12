import { useState } from 'react'
import { useTheme } from 'next-themes'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { THEME_COLORS } from '@/lib/utils'

interface Props {
  value: string
  onChange: (color: string) => void
}

export function ColorPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const { theme } = useTheme()

  const displayColors = THEME_COLORS.map((c) => theme === 'dark' ? c.dark : c.light)

  const handleSelect = (lightColor: string) => {
    onChange(lightColor)
    setOpen(false)
  }

  const currentDisplay = (() => {
    const pair = THEME_COLORS.find((c) => c.light === value || c.dark === value)
    return pair ? (theme === 'dark' ? pair.dark : pair.light) : value
  })()

  return (
    <>
      <div
        className="flex h-9 w-9 cursor-pointer items-center justify-center hover:bg-bg-hover rounded"
        onClick={() => setOpen(true)}
      >
        <div className="h-5 w-5 rounded-sm border border-border" style={{ backgroundColor: currentDisplay }} />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-4 border-border bg-bg-secondary sm:max-w-[280px]">
          <DialogHeader>
            <DialogTitle className="text-text-primary text-sm">选择颜色</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-6 gap-2">
            {THEME_COLORS.map((c) => {
              const display = theme === 'dark' ? c.dark : c.light
              const isSelected = value === c.light || value === c.dark
              return (
                <button
                  key={c.light}
                  onClick={() => handleSelect(c.light)}
                  className={`h-7 w-7 rounded-md border transition-transform hover:scale-115 ${
                    isSelected ? 'ring-2 ring-ring ring-offset-1 ring-offset-background' : 'border-border'
                  }`}
                  style={{ backgroundColor: display }}
                  title={c.light}
                />
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}