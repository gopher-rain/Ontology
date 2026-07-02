import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Checkbox } from '@/components/ui/checkbox'
import { GitGraph, Grid3X3, Settings } from 'lucide-react'
import { useState } from 'react'

export interface OntologyGraphPanelProps {
  layout: 'force' | 'layered'
  onLayoutChange: (layout: 'force' | 'layered') => void
  spacing: number
  onSpacingChange: (spacing: number) => void
  showEdgeLabels: boolean
  onShowEdgeLabelsChange: (show: boolean) => void
  showGrid: boolean
  onShowGridChange: (show: boolean) => void
  showMiniMap: boolean
  onShowMiniMapChange: (show: boolean) => void
  extraControls?: React.ReactNode
}

export function OntologyGraphPanel({
  layout,
  onLayoutChange,
  spacing,
  onSpacingChange,
  showEdgeLabels,
  onShowEdgeLabelsChange,
  showGrid,
  onShowGridChange,
  showMiniMap,
  onShowMiniMapChange,
  extraControls,
}: OntologyGraphPanelProps) {
  const [open, setOpen] = useState(false)

  if (!open) {
    return (
      <div className="absolute right-4 top-1/2 -translate-y-1/2 z-10">
        <Button
          variant="outline"
          size="icon"
          className="border-zinc-700 bg-zinc-900/95 text-zinc-300 hover:bg-zinc-800"
          onClick={() => setOpen(true)}
        >
          <Settings className="h-4 w-4" />
        </Button>
      </div>
    )
  }

  return (
    <div className="absolute right-4 top-1/2 -translate-y-1/2 z-10">
      <div className="flex w-52 flex-col gap-3 rounded-xl border border-zinc-700 bg-zinc-900/95 p-4 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-zinc-200">视图</h3>

        <div className="space-y-3">
          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-400">布局</p>
            <ToggleGroup
              type="single"
              value={layout}
              onValueChange={(v) => { if (v) onLayoutChange(v as 'force' | 'layered') }}
              className="w-full justify-start"
            >
              <ToggleGroupItem value="force" aria-label="Force layout" className="flex-1 gap-1.5 text-xs data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                <GitGraph className="h-3.5 w-3.5" />
                Force
              </ToggleGroupItem>
              <ToggleGroupItem value="layered" aria-label="Layered layout" className="flex-1 gap-1.5 text-xs data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                <Grid3X3 className="h-3.5 w-3.5" />
                Layer
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-400">间距</p>
            <div className="flex items-center gap-2">
              <Slider
                value={[spacing]}
                onValueChange={([v]) => onSpacingChange(v)}
                min={20}
                max={150}
                step={5}
                className="flex-1"
              />
              <span className="text-xs text-zinc-400 w-8 text-right">{spacing}</span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-400">显示</p>
            <div className="grid grid-cols-2 gap-2">
              <label htmlFor="panel-edge-labels" className="flex cursor-pointer items-center gap-2">
                <Checkbox id="panel-edge-labels" checked={showEdgeLabels} onCheckedChange={(c) => onShowEdgeLabelsChange(c as boolean)} />
                <span className="text-sm text-zinc-200">关系</span>
              </label>
              <label htmlFor="panel-show-grid" className="flex cursor-pointer items-center gap-2">
                <Checkbox id="panel-show-grid" checked={showGrid} onCheckedChange={(c) => onShowGridChange(c as boolean)} />
                <span className="text-sm text-zinc-200">网格</span>
              </label>
              <label htmlFor="panel-show-minimap" className="flex cursor-pointer items-center gap-2">
                <Checkbox id="panel-show-minimap" checked={showMiniMap} onCheckedChange={(c) => onShowMiniMapChange(c as boolean)} />
                <span className="text-sm text-zinc-200">小地图</span>
              </label>
              {extraControls}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}