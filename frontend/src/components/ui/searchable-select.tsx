import { useState, useRef, useEffect, useMemo } from "react"
import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface SearchableSelectProps {
  options: Array<{ value: string; label: string; desc?: string; group?: string; keywords?: string }>
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  triggerClassName?: string
}

export function SearchableSelect({ options, value, onChange, placeholder = "选择...", className, triggerClassName }: SearchableSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const ref = useRef<HTMLDivElement>(null)
  const selectedOption = options.find(o => o.value === value)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const filtered = useMemo(() => {
    if (!query) return options.slice(0, 50)
    const q = query.toLowerCase()
    return options.filter(o => {
      if (o.label.toLowerCase().includes(q)) return true
      if (o.desc?.toLowerCase().includes(q)) return true
      if (o.keywords?.toLowerCase().includes(q)) return true
      return false
    }).slice(0, 50)
  }, [options, query])

  return (
    <div ref={ref} className={cn("relative", className)}>
      <div className="relative">
        <Search className="absolute left-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 text-text-muted" />
        <Input
          placeholder={placeholder}
          value={open ? query : (selectedOption?.label || "")}
          onChange={(e) => { setQuery(e.target.value); if (!open) setOpen(true) }}
          onFocus={() => { setOpen(true); setQuery("") }}
          className={cn("h-6 border-border bg-transparent pl-5 pr-5 text-[10px] text-text-primary placeholder:text-text-muted", triggerClassName)}
        />
        {(open ? query : selectedOption?.label) && (
          <button
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-secondary"
            onClick={() => { setQuery(""); onChange(""); setOpen(false) }}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        )}
      </div>
      {open && (
        <div className="absolute top-full left-0 right-0 mt-1 rounded-md border border-border bg-bg-secondary shadow-lg z-50 max-h-40 overflow-y-auto">
          {filtered.length > 0 ? (
            filtered.map(opt => (
              <button
                key={opt.value}
                className={cn(
                  "w-full text-left px-2 py-1 text-[10px] text-text-primary hover:bg-bg-hover",
                  value === opt.value && "bg-accent-blue/10 text-accent-blue"
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(opt.value); setQuery(""); setOpen(false) }}
              >
                {opt.label}
              </button>
            ))
          ) : (
            <div className="px-2 py-2 text-[10px] text-text-muted text-center">无匹配结果</div>
          )}
        </div>
      )}
    </div>
  )}