import { useEffect, useRef, useCallback, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import cytoscape, { type Core } from 'cytoscape'
import coseBilkent from 'cytoscape-cose-bilkent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ZoomIn, ZoomOut, Grid3X3, GitGraph, Search } from 'lucide-react'

cytoscape.use(coseBilkent)

export default function InstancesPage() {
  const { id } = useParams<{ id: string }>()
  const containerRef = useRef<HTMLDivElement>(null)
  const cyRef = useRef<Core | null>(null)
  const selectOntology = useOntologyStore((s) => s.selectOntology)
  const classes = useOntologyStore((s) => s.classes)
  const filters = useOntologyStore((s) => s.instanceFilters)
  const setFilters = useOntologyStore((s) => s.setInstanceFilters)
  const selectedInstanceId = useOntologyStore((s) => s.selectedInstanceId)
  const selectInstance = useOntologyStore((s) => s.selectInstance)
  const instances = useOntologyStore((s) => s.instances)
  const relations = useOntologyStore((s) => s.relations)

  // 获取实例所属类的颜色
  const getInstanceColor = useCallback((instanceId: string) => {
    const inst = instances.find((i) => i.id === instanceId)
    if (!inst) return '#3b82f6'
    const cls = classes.find((c) => c.id === inst.classId)
    return cls?.iconColor ?? '#3b82f6'
  }, [instances, classes])

  // 获取关系名称
  const getRelationName = useCallback((relationId: string) => {
    const rel = relations.find((r) => r.id === relationId)
    return rel?.name ?? relationId
  }, [relations])

  const filteredInstances = useMemo(() => {
    return instances.filter((inst) => {
      if (filters.status !== 'all' && inst.status !== filters.status) return false
      if (filters.classIds.length > 0 && !filters.classIds.includes(inst.classId)) return false
      if (filters.search) {
        const q = filters.search.toLowerCase()
        if (!inst.name.toLowerCase().includes(q) && !inst.description.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [instances, filters])

  useEffect(() => {
    if (id) selectOntology(id)
  }, [id, selectOntology])

  useEffect(() => {
    if (!containerRef.current || filteredInstances.length === 0) return

    if (cyRef.current) {
      cyRef.current.destroy()
    }

    // 构建 edges：从实例的 relations 数组生成
    const edges: cytoscape.ElementDefinition[] = []
    const instanceIdSet = new Set(filteredInstances.map((inst) => inst.id))
    filteredInstances.forEach((inst) => {
      inst.relations.forEach((rel) => {
        // 只渲染目标和源都在当前过滤结果中的边
        if (!instanceIdSet.has(rel.targetInstanceId)) return
        const sourceColor = getInstanceColor(inst.id)
        edges.push({
          data: {
            id: `${inst.id}->${rel.targetInstanceId}::${rel.relationId}`,
            source: inst.id,
            target: rel.targetInstanceId,
            label: getRelationName(rel.relationId),
            color: sourceColor,
          },
        })
      })
    })

    const cy = cytoscape({
      container: containerRef.current,
      style: [
        {
          selector: 'node',
          style: {
            'background-color': '#3b82f6',
            'width': 'mapData(size, 1, 10, 4, 12)',
            'height': 'mapData(size, 1, 10, 4, 12)',
            'opacity': 0.8,
          },
        },
        {
          selector: 'edge',
          style: {
            'width': 1.5,
            'line-color': 'data(color)',
            'target-arrow-color': 'data(color)',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            'opacity': 0.6,
            'label': 'data(label)',
            'font-size': '9px',
            'color': '#888',
            'text-background-color': '#1a1a2e',
            'text-background-opacity': 0.7,
            'text-background-padding': '2px',
          },
        },
        {
          // 自环边使用特殊的弯曲样式
          selector: 'edge[source = target]',
          style: {
            'curve-style': 'bezier',
            'loop-direction': '-45deg',
            'loop-sweep': '90deg',
            'control-point-step-size': 40,
          },
        },
      ],
      elements: [
        ...filteredInstances.map((inst) => ({
          data: {
            id: inst.id,
            label: inst.name,
            size: Object.keys(inst.properties).length + 2,
          },
        })),
        ...edges,
      ],
    })

    cy.on('tap', 'node', (evt) => {
      const nodeId = evt.target.id()
      selectInstance(nodeId === selectedInstanceId ? null : nodeId)
    })

    cy.layout({
      name: 'cose-bilkent',
      animate: true,
      nodeDimensionsIncludeLabels: false,
      idealEdgeLength: filters.forceLinkDistance,
      nodeRepulsion: Math.abs(filters.forceRepulsion),
    } as cytoscape.LayoutOptions).run()

    cyRef.current = cy

    return () => {
      cy.destroy()
      cyRef.current = null
    }
  }, [filteredInstances, filters.forceLinkDistance, filters.forceRepulsion, relations])

  const handleZoomIn = useCallback(() => {
    cyRef.current?.zoom(cyRef.current.zoom() * 1.2)
  }, [])

  const handleZoomOut = useCallback(() => {
    cyRef.current?.zoom(cyRef.current.zoom() / 1.2)
  }, [])

  // Get all class IDs from the current ontology
  const classOptions = classes.map((c) => ({
    id: c.id,
    name: c.name,
    checked: filters.classIds.length === 0 || filters.classIds.includes(c.id),
  }))

  const toggleClass = (classId: string) => {
    const current = filters.classIds.includes(classId)
      ? filters.classIds.filter((id) => id !== classId)
      : [...filters.classIds, classId]
    setFilters({ classIds: current })
  }

  const selectedInstance = filteredInstances.find((inst) => inst.id === selectedInstanceId)
  const selectedClass = classes.find((c) => c.id === selectedInstance?.classId)

  return (
    <div className="flex h-full">
      {/* Filter Panel */}
      <div className="w-[220px] shrink-0 overflow-y-auto border-r border-border bg-bg-secondary p-4">
        <div className="mb-6">
          <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
            Search
          </h3>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <Input
              placeholder="Search..."
              value={filters.search}
              onChange={(e) => setFilters({ search: e.target.value })}
              className="border-border bg-bg-tertiary pl-8 text-xs"
            />
          </div>
        </div>

        <div className="mb-6">
          <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
            Force Params
          </h3>
          <div className="mb-4">
            <div className="mb-2 flex justify-between text-xs">
              <Label className="text-text-secondary">Link Distance</Label>
              <span className="text-text-muted">{filters.forceLinkDistance}</span>
            </div>
            <Slider
              value={[filters.forceLinkDistance]}
              onValueChange={([v]) => setFilters({ forceLinkDistance: v })}
              min={50}
              max={500}
              step={10}
            />
          </div>
          <div>
            <div className="mb-2 flex justify-between text-xs">
              <Label className="text-text-secondary">Repulsion</Label>
              <span className="text-text-muted">{filters.forceRepulsion}</span>
            </div>
            <Slider
              value={[filters.forceRepulsion]}
              onValueChange={([v]) => setFilters({ forceRepulsion: v })}
              min={-1000}
              max={-100}
              step={10}
            />
          </div>
        </div>

        <div>
          <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
            Class Filter
          </h3>
          <div className="flex gap-2 mb-3">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setFilters({ classIds: [] })}
            >
              All
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setFilters({ classIds: classes.map((c) => c.id) })}
            >
              None
            </Button>
          </div>
          <div className="space-y-1.5">
            {classOptions.map((opt) => (
              <label
                key={opt.id}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-bg-hover"
              >
                <Checkbox
                  checked={filters.classIds.length === 0 || filters.classIds.includes(opt.id)}
                  onCheckedChange={() => toggleClass(opt.id)}
                  className="h-3.5 w-3.5"
                />
                <span className="text-xs text-text-secondary">{opt.name}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Graph Area */}
      <div className="relative flex-1">
        <div className="absolute right-4 top-4 z-10 flex gap-2">
          <ToggleGroup type="single" value="force">
            <ToggleGroupItem value="force" aria-label="Force layout" className="h-9 gap-1.5 px-3 text-xs">
              <GitGraph className="h-3.5 w-3.5" />
              Force
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div ref={containerRef} className="h-full w-full" />

        <div className="absolute bottom-4 right-4 z-10 flex flex-col gap-1">
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={handleZoomIn}>
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={handleZoomOut}>
            <ZoomOut className="h-4 w-4" />
          </Button>
        </div>

        {/* Detail Sheet */}
        <Sheet open={!!selectedInstance} onOpenChange={() => selectInstance(null)}>
          <SheetContent className="border-l border-border bg-bg-secondary sm:max-w-[400px]">
            <SheetHeader>
              <SheetTitle className="text-text-primary">{selectedInstance?.name}</SheetTitle>
            </SheetHeader>
            <div className="mt-6 space-y-4">
              <p className="text-sm text-text-secondary">{selectedInstance?.description}</p>
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-muted">Class:</span>
                <span className="text-sm text-text-primary">{selectedClass?.name}</span>
              </div>
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                  Properties
                </h4>
                {selectedInstance?.properties && Object.keys(selectedInstance.properties).length > 0 ? (
                  <div className="space-y-1.5">
                    {Object.entries(selectedInstance.properties).map(([key, value]) => (
                      <div key={key} className="flex justify-between rounded-md bg-bg-tertiary px-3 py-1.5 text-xs">
                        <span className="text-text-secondary">{key}</span>
                        <span className="text-text-primary">{String(value)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-text-muted">No properties</p>
                )}
              </div>
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                  Relations
                </h4>
                {selectedInstance?.relations && selectedInstance.relations.length > 0 ? (
                  <div className="space-y-1.5">
                    {selectedInstance.relations.map((rel) => {
                      const targetInst = instances.find((i) => i.id === rel.targetInstanceId)
                      return (
                        <div key={rel.relationId + rel.targetInstanceId} className="flex justify-between rounded-md bg-bg-tertiary px-3 py-1.5 text-xs">
                          <span className="text-text-secondary">{getRelationName(rel.relationId)}</span>
                          <span className="text-text-primary">{targetInst?.name ?? rel.targetInstanceId}</span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-text-muted">No relations</p>
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  )
}