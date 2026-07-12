import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Checkbox } from '@/components/ui/checkbox'
import { GitGraph, Grid3X3, Settings, ArrowDown, ArrowRight } from 'lucide-react'

function EdgeShapePreview({ shape, active }: { shape: string; active: boolean }) {
  const color = active ? 'var(--color-accent-purple)' : 'var(--color-text-muted)'
  const d =
    shape === 'bezier'
      ? 'M4,22 C4,6 28,6 28,22'
      : shape === 'smoothstep'
        ? 'M4,22 L12,22 L12,6 L20,6 L20,22 L28,22'
        : 'M4,22 L28,6'
  return (
    <svg width="32" height="28" viewBox="0 0 32 28">
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" />
      <polygon points="26,20 28,22 26,24" fill={color} />
    </svg>
  )
}

export interface OntologyGraphPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  layout: 'force' | 'layered'
  onLayoutChange: (layout: 'force' | 'layered') => void
  layoutDirection?: 'TB' | 'LR'
  onLayoutDirectionChange?: (dir: 'TB' | 'LR') => void
  spacing: number
  onSpacingChange: (spacing: number) => void
  onSpacingCommit?: (spacing: number) => void
  showEdgeLabels: boolean
  onShowEdgeLabelsChange: (show: boolean) => void
  showGrid: boolean
  onShowGridChange: (show: boolean) => void
  showMiniMap: boolean
  onShowMiniMapChange: (show: boolean) => void
  edgeShape?: 'bezier' | 'smoothstep' | 'straight'
  onEdgeShapeChange?: (shape: 'bezier' | 'smoothstep' | 'straight') => void
  edgeAnimation?: 'static' | 'dynamic'
  onEdgeAnimationChange?: (mode: 'static' | 'dynamic') => void
  extraControls?: React.ReactNode
}

export function OntologyGraphPanel({
  open,
  onOpenChange,
  layout,
  onLayoutChange,
  layoutDirection,
  onLayoutDirectionChange,
  spacing,
  onSpacingChange,
  onSpacingCommit,
  showEdgeLabels,
  onShowEdgeLabelsChange,
  showGrid,
  onShowGridChange,
  showMiniMap,
  onShowMiniMapChange,
  edgeShape,
  onEdgeShapeChange,
  edgeAnimation,
  onEdgeAnimationChange,
  extraControls,
}: OntologyGraphPanelProps) {
  if (!open) {
    return (
      <div className="absolute right-4 top-1/2 -translate-y-1/2 z-10">
        <Button
          variant="outline"
          size="icon"
          className="border-border bg-bg-secondary/95 text-text-secondary hover:bg-bg-hover"
          onClick={() => onOpenChange(true)}
        >
          <Settings className="h-4 w-4" />
        </Button>
      </div>
    )
  }

  return (
    <div className="absolute right-4 top-1/2 -translate-y-1/2 z-10">
      <div className="flex w-52 flex-col gap-3 rounded-xl border border-border bg-bg-secondary/95 p-4 backdrop-blur-sm">
        <h3 className="text-sm font-semibold text-text-primary">视图</h3>

        <div className="space-y-3">
          <div className="space-y-2">
            <p className="text-xs font-medium text-text-secondary">布局</p>
            <ToggleGroup
              type="single"
              value={layout}
              onValueChange={(v) => { if (v && v !== layout) onLayoutChange(v as 'force' | 'layered') }}
              className="w-full justify-start"
            >
              <ToggleGroupItem value="force" aria-label="Force layout" className="flex-1 gap-1.5 text-xs cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                <GitGraph className="h-3.5 w-3.5" />
                Force
              </ToggleGroupItem>
              <ToggleGroupItem value="layered" aria-label="Layered layout" className="flex-1 gap-1.5 text-xs cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                <Grid3X3 className="h-3.5 w-3.5" />
                Layer
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          {layout === 'layered' && layoutDirection && onLayoutDirectionChange && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-text-secondary">方向</p>
              <ToggleGroup
                type="single"
                value={layoutDirection}
                onValueChange={(v) => { if (v && v !== layoutDirection) onLayoutDirectionChange(v as 'TB' | 'LR') }}
                className="w-full justify-start"
              >
                <ToggleGroupItem value="TB" aria-label="Top to Bottom" className="flex-1 gap-1.5 text-xs cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                  <ArrowDown className="h-3.5 w-3.5" />
                  上下
                </ToggleGroupItem>
                <ToggleGroupItem value="LR" aria-label="Left to Right" className="flex-1 gap-1.5 text-xs cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                  <ArrowRight className="h-3.5 w-3.5" />
                  左右
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-medium text-text-secondary">间距</p>
            <div className="flex items-center gap-2">
              <Slider
                value={[spacing]}
                onValueChange={([v]) => onSpacingChange(v)}
                onValueCommit={([v]) => onSpacingCommit?.(v)}
                min={20}
                max={150}
                step={5}
                className="flex-1"
              />
              <span className="text-xs text-text-secondary w-8 text-right">{spacing}</span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-text-secondary">显示</p>
            <div className="grid grid-cols-2 gap-2">
              <label htmlFor="panel-edge-labels" className="flex cursor-pointer items-center gap-2">
                <Checkbox id="panel-edge-labels" checked={showEdgeLabels} onCheckedChange={(c) => onShowEdgeLabelsChange(c as boolean)} />
                <span className="text-sm text-text-primary">关系</span>
              </label>
              <label htmlFor="panel-show-grid" className="flex cursor-pointer items-center gap-2">
                <Checkbox id="panel-show-grid" checked={showGrid} onCheckedChange={(c) => onShowGridChange(c as boolean)} />
                <span className="text-sm text-text-primary">网格</span>
              </label>
              {extraControls}
            </div>
          </div>

          {edgeShape && onEdgeShapeChange && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-text-secondary">边形状</p>
              <ToggleGroup
                type="single"
                value={edgeShape}
                onValueChange={(v) => { if (v) onEdgeShapeChange(v as 'bezier' | 'smoothstep' | 'straight') }}
                className="w-full justify-start"
              >
                <ToggleGroupItem value="bezier" aria-label="贝塞尔曲线" className="flex-1 flex-col gap-1 py-1.5 text-[10px] cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                  <EdgeShapePreview shape="bezier" active={edgeShape === 'bezier'} />
                  曲线
                </ToggleGroupItem>
                <ToggleGroupItem value="smoothstep" aria-label="平滑折线" className="flex-1 flex-col gap-1 py-1.5 text-[10px] cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                  <EdgeShapePreview shape="smoothstep" active={edgeShape === 'smoothstep'} />
                  折线
                </ToggleGroupItem>
                <ToggleGroupItem value="straight" aria-label="直线" className="flex-1 flex-col gap-1 py-1.5 text-[10px] cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                  <EdgeShapePreview shape="straight" active={edgeShape === 'straight'} />
                  直线
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}

          {edgeAnimation && onEdgeAnimationChange && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-text-secondary">动画</p>
              <ToggleGroup
                type="single"
                value={edgeAnimation}
                onValueChange={(v) => { if (v) onEdgeAnimationChange(v as 'static' | 'dynamic') }}
                className="w-full justify-start"
              >
                <ToggleGroupItem value="static" aria-label="静态" className="flex-1 gap-1.5 text-xs cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                  静态
                </ToggleGroupItem>
                <ToggleGroupItem value="dynamic" aria-label="动态" className="flex-1 gap-1.5 text-xs cursor-pointer data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple data-[state=on]:border-accent-purple/30">
                  动态
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}