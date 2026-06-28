import { Zap } from 'lucide-react'

export default function ActionTypesPlaceholder() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-orange/10">
          <Zap className="h-8 w-8 text-accent-orange" />
        </div>
        <h2 className="mb-2 text-lg font-semibold text-text-primary">Action Types</h2>
        <p className="text-sm text-text-muted">
          Action Types management will be available in Phase 2.
        </p>
      </div>
    </div>
  )
}