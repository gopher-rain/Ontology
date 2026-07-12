import { Loader2 } from 'lucide-react'

export function DataLoading() {
  return (
    <div className="flex flex-col items-center justify-center h-full">
      <Loader2 className="h-8 w-8 text-accent-purple animate-spin mb-3" />
      <p className="text-[12px] text-text-muted">加载中...</p>
    </div>
  )
}