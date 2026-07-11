import { useLocation, useParams, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { SidebarTrigger } from '@/components/ui/sidebar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { useOntologyStore } from '@/store/ontologyStore'
import { ChevronRight, Plus, Bell, Search, Save, List, Share2, X, Download, Zap, Brain, Shield } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CreateClassDialog } from '@/components/CreateClassDialog'
import { getExportUrl } from '@/lib/api'
import { toast } from 'sonner'

const breadcrumbLabels: Record<string, string> = {
  ontologies: 'Ontologies',
  classes: 'Classes',
  relations: 'Relations',
  properties: 'Properties',
  instances: 'Instances',
  list: 'List',
  'action-types': 'Action Types',
  topology: 'Topology',
  'page-configs': 'Page Configs',
  sparql: 'SPARQL',
  search: 'Global Search',
  validation: 'Validation',
  reasoning: 'Reasoning',
}

export function TopBar() {
  const location = useLocation()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const currentOntology = useOntologyStore((s) =>
    s.ontologies.find((o) => o.id === id)
  )
  const classSearchQuery = useOntologyStore((s) => s.classSearchQuery)
  const setClassSearchQuery = useOntologyStore((s) => s.setClassSearchQuery)
  const classViewMode = useOntologyStore((s) => s.classViewMode)
  const setClassViewMode = useOntologyStore((s) => s.setClassViewMode)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const saveOntology = useOntologyStore((s) => s.saveOntology)
  const pendingNodePositions = useOntologyStore((s) => s.pendingNodePositions)
  const pendingEdgeHandles = useOntologyStore((s) => s.pendingEdgeHandles)
  const isDirty = useOntologyStore((s) => s.isDirty)
  const pendingLabelOffsets = useOntologyStore((s) => s.pendingLabelOffsets)
  const hasPending = isDirty
    || (pendingNodePositions !== null && Object.keys(pendingNodePositions).length > 0)
    || (pendingEdgeHandles !== null && Object.keys(pendingEdgeHandles).length > 0)
    || (pendingLabelOffsets !== null && Object.keys(pendingLabelOffsets).length > 0)
  const [saved, setSaved] = useState(false)
  const isReasoningPage = location.pathname.includes('/reasoning')
  const reasoningReasoner = useOntologyStore((s) => s.reasoningReasoner)
  const setReasoningReasoner = useOntologyStore((s) => s.setReasoningReasoner)
  const triggerReasoning = useOntologyStore((s) => s.triggerReasoning)
  const reasoningRunning = useOntologyStore((s) => s.reasoningRunning)
  const setReasoningRunning = useOntologyStore((s) => s.setReasoningRunning)
  const isValidationPage = location.pathname.includes('/validation')
  const triggerValidation = useOntologyStore((s) => s.triggerValidation)

  const segments = location.pathname.split('/').filter(Boolean).filter(s => s !== 'ontologies' && s !== 'list')
  const isClassesPage = location.pathname.includes('/classes')
  const isInstancesPage = location.pathname.includes('/instances') && !location.pathname.includes('/graph')
  const instanceViewMode = useOntologyStore((s) => s.instanceViewMode)
  const setInstanceViewMode = useOntologyStore((s) => s.setInstanceViewMode)
  const instanceClassFilter = useOntologyStore((s) => s.instanceClassFilter)
  const classes = useOntologyStore((s) => s.classes)
  const instances = useOntologyStore((s) => s.instances)
  const instanceSearchQuery = useOntologyStore((s) => s.instanceSearchQuery)
  const setInstanceSearchQuery = useOntologyStore((s) => s.setInstanceSearchQuery)
  const selectInstance = useOntologyStore((s) => s.selectInstance)
  const selectClass = useOntologyStore((s) => s.selectClass)
  const setClassGraphExploreMode = useOntologyStore((s) => s.setClassGraphExploreMode)
  const [classSearchOpen, setClassSearchOpen] = useState(false)
  const classSearchResults = (() => {
    if (!classSearchQuery) return classes.slice(0, 8)
    const q = classSearchQuery.toLowerCase()
    return classes.filter(
      (c) => c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.label && c.label.toLowerCase().includes(q)),
    ).slice(0, 8)
  })()
  const [instanceSearchOpen, setInstanceSearchOpen] = useState(false)
  const instanceSearchResults = (() => {
    const filtered = instanceClassFilter === 'all'
      ? instances
      : instances.filter((inst) => inst.classId === instanceClassFilter)
    if (!instanceSearchQuery) return filtered.slice(0, 8)
    const q = instanceSearchQuery.toLowerCase()
    return filtered.filter((inst) => inst.name.toLowerCase().includes(q)).slice(0, 8)
  })()
  const getClassName = (clsId: string) => classes.find((c) => c.id === clsId)?.label || classes.find((c) => c.id === clsId)?.name || clsId
  const isRelationsPage = location.pathname.includes('/relations')
  const isPropertiesPage = location.pathname.includes('/properties')
  const isActionTypesPage = location.pathname.includes('/action-types')
  const isInferenceRulesPage = location.pathname.includes('/inference-rules')
  const setInstanceCreateDialogOpen = useOntologyStore((s) => s.setInstanceCreateDialogOpen)
  const setInstanceClassFilter = useOntologyStore((s) => s.setInstanceClassFilter)
  const relationSearchQuery = useOntologyStore((s) => s.relationSearchQuery)
  const setRelationSearchQuery = useOntologyStore((s) => s.setRelationSearchQuery)
  const setRelationCreateDialogOpen = useOntologyStore((s) => s.setRelationCreateDialogOpen)
  const relations = useOntologyStore((s) => s.relations)
  const relationClassFilter = useOntologyStore((s) => s.relationClassFilter)
  const [relationSearchOpen, setRelationSearchOpen] = useState(false)
  const relationSearchResults = (() => {
    const base = relationClassFilter !== 'all'
      ? relations.filter((r) =>
          r.endpoints.some((ep) => ep.sourceClassId === relationClassFilter || ep.targetClassId === relationClassFilter)
        )
      : relations
    if (!relationSearchQuery) return base.slice(0, 8)
    const q = relationSearchQuery.toLowerCase()
    return base.filter((r) =>
      r.name.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    ).slice(0, 8)
  })()
  const propertySearchQuery = useOntologyStore((s) => s.propertySearchQuery)
  const setPropertySearchQuery = useOntologyStore((s) => s.setPropertySearchQuery)
  const setPropertyCreateDialogOpen = useOntologyStore((s) => s.setPropertyCreateDialogOpen)
  const properties = useOntologyStore((s) => s.properties)
  const propertyClassFilter = useOntologyStore((s) => s.propertyClassFilter)
  const [propertySearchOpen, setPropertySearchOpen] = useState(false)
  const propertySearchResults = (() => {
    const base = propertyClassFilter !== 'all'
      ? properties.filter((p) =>
          p.bindings.some((b: any) => b.classId === propertyClassFilter)
        )
      : properties
    if (!propertySearchQuery) return base.slice(0, 8)
    const q = propertySearchQuery.toLowerCase()
    return base.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q)
    ).slice(0, 8)
  })()
  const setActionTypeCreateDialogOpen = useOntologyStore((s) => s.setActionTypeCreateDialogOpen)
  const setInferenceRuleCreateDialogOpen = useOntologyStore((s) => s.setInferenceRuleCreateDialogOpen)

  const handleSavePosition = () => {
    if (!id) return
    saveOntology(id)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  const handleExport = async () => {
    if (!id || !currentOntology) return
    try {
      const url = getExportUrl(id)
      const res = await fetch(url)
      if (!res.ok) throw new Error(`导出失败: ${res.status}`)
      const blob = await res.blob()
      const blobUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = `${currentOntology.name.replace(/[/\\ ]/g, '_')}.ttl`
      a.click()
      URL.revokeObjectURL(blobUrl)
    } catch {
      toast.error('导出失败')
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-bg-secondary px-4">
      <div className="flex items-center gap-3">
        <SidebarTrigger className="text-text-secondary hover:text-text-primary" />
        <Breadcrumb>
          <BreadcrumbList>
            {segments.map((seg, i) => {
              const isLast = i === segments.length - 1
              const label = currentOntology && seg === id ? currentOntology.name : (breadcrumbLabels[seg] ?? seg)
              const href = '/' + segments.slice(0, i + 1).join('/')
              const isOntologyId = seg === id

              return (
                <div key={seg} className="flex items-center gap-1.5">
                  {i > 0 && (
                    <BreadcrumbSeparator>
                      <ChevronRight className="h-3 w-3 text-text-muted" />
                    </BreadcrumbSeparator>
                  )}
                  <BreadcrumbItem>
                    {isOntologyId ? (
                      <span className="text-[13px] font-medium text-text-primary">
                        {label}
                      </span>
                    ) : (
                      <BreadcrumbLink
                        href={href}
                        className={`text-[13px] ${isLast ? 'font-medium text-text-primary' : 'text-text-secondary hover:text-text-primary'}`}
                      >
                        {label}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                </div>
              )
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex items-center gap-2">
        {isClassesPage && id && (
          <>
            <div className="relative w-56">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <Input
                placeholder="搜索类..."
                value={classSearchQuery}
                onChange={(e) => setClassSearchQuery(e.target.value)}
                onFocus={() => setClassSearchOpen(true)}
                onBlur={() => setTimeout(() => setClassSearchOpen(false), 200)}
                className="h-8 border-border bg-bg-tertiary pl-8 pr-8 text-xs text-text-primary placeholder:text-text-muted"
              />
              {classSearchQuery && (
                <button
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-secondary"
                  onClick={() => { setClassSearchQuery(''); setClassGraphExploreMode(false); selectClass(null) }}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
              {classSearchOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 rounded-md border border-border bg-bg-secondary shadow-lg z-50 max-h-60 overflow-y-auto">
                  {classSearchResults.length > 0 ? (
                    classSearchResults.map((cls) => (
                      <button
                        key={cls.id}
                        className="w-full text-left px-3 py-1.5 text-xs text-text-primary hover:bg-bg-hover"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setClassSearchQuery(cls.label || cls.name); selectClass(cls.id); setClassGraphExploreMode(true); setClassSearchOpen(false) }}
                      >
                        {cls.label && cls.label !== cls.name ? `${cls.label} (${cls.name})` : cls.name}
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-3 text-xs text-text-muted text-center">未找到匹配的类</div>
                  )}
                </div>
              )}
            </div>
            {classViewMode === 'graph' && (
              <Button
                size="sm"
                variant="ghost"
                disabled={!hasPending}
                className={`h-8 gap-1.5 text-xs ${saved ? 'text-green-500' : 'text-text-secondary hover:text-text-primary'} disabled:opacity-30`}
                onClick={handleSavePosition}
              >
                <Save className="h-3.5 w-3.5" />
                {saved ? 'Saved' : 'Save'}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-8 gap-1.5 text-xs text-text-secondary hover:text-text-primary"
              onClick={handleExport}
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
            <ToggleGroup type="single" className="border border-border rounded-md" value={classViewMode} onValueChange={(v) => v && setClassViewMode(v as 'list' | 'graph')}>
              <ToggleGroupItem value="list" aria-label="列表视图" className="h-8 w-8 px-2">
                <List className="h-3.5 w-3.5" />
              </ToggleGroupItem>
              <ToggleGroupItem value="graph" aria-label="图视图" className="h-8 w-8 px-2">
                <Share2 className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </ToggleGroup>
          </>
        )}
        {isInstancesPage && id && (
          <>
            <div className="relative w-52">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <Input
                placeholder="搜索实例..."
                value={instanceSearchQuery}
                onChange={(e) => setInstanceSearchQuery(e.target.value)}
                onFocus={() => setInstanceSearchOpen(true)}
                onBlur={() => setTimeout(() => setInstanceSearchOpen(false), 200)}
                className="h-8 border-border bg-bg-tertiary pl-8 pr-8 text-xs text-text-primary placeholder:text-text-muted"
              />
              {instanceSearchQuery && (
                <button
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-secondary"
                  onClick={() => { setInstanceSearchQuery(''); selectInstance(null); setInstanceClassFilter('all') }}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
              {instanceSearchOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 rounded-md border border-border bg-bg-secondary shadow-lg z-50 max-h-60 overflow-y-auto">
                  {instanceSearchResults.length > 0 ? (
                    instanceSearchResults.map((inst) => (
                      <button
                        key={inst.id}
                        className="w-full text-left px-3 py-1.5 text-xs text-text-primary hover:bg-bg-hover"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setInstanceSearchQuery(inst.name); selectInstance(inst.id); setInstanceSearchOpen(false) }}
                      >
                        {inst.name}
                        <span className="text-text-muted ml-2">{getClassName(inst.classId)}</span>
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-3 text-xs text-text-muted text-center">未找到匹配的实例</div>
                  )}
                </div>
              )}
            </div>
            <ToggleGroup type="single" className="border border-border rounded-md" value={instanceViewMode} onValueChange={(v) => v && setInstanceViewMode(v as 'list' | 'graph')}>
              <ToggleGroupItem value="list" aria-label="列表视图" className="h-8 w-8 px-2">
                <List className="h-3.5 w-3.5" />
              </ToggleGroupItem>
              <ToggleGroupItem value="graph" aria-label="拓扑视图" className="h-8 w-8 px-2">
                <Share2 className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </ToggleGroup>
            <Button size="sm" className="h-8 gap-1.5 bg-accent-purple text-xs hover:bg-accent-purple/90" onClick={() => setInstanceCreateDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />新建实例
            </Button>
          </>
        )}
        {isRelationsPage && id && (
          <>
            <div className="relative w-52">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <Input
                placeholder="搜索关系..."
                value={relationSearchQuery}
                onChange={(e) => setRelationSearchQuery(e.target.value)}
                onFocus={() => setRelationSearchOpen(true)}
                onBlur={() => setTimeout(() => setRelationSearchOpen(false), 200)}
                className="h-8 border-border bg-bg-tertiary pl-8 pr-8 text-xs text-text-primary placeholder:text-text-muted"
              />
              {relationSearchQuery && (
                <button
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-secondary"
                  onClick={() => setRelationSearchQuery('')}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
              {relationSearchOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 rounded-md border border-border bg-bg-secondary shadow-lg z-50 max-h-60 overflow-y-auto">
                  {relationSearchResults.length > 0 ? (
                    relationSearchResults.map((rel) => (
                      <button
                        key={rel.id}
                        className="w-full text-left px-3 py-1.5 text-xs text-text-primary hover:bg-bg-hover"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setRelationSearchQuery(rel.name); setRelationSearchOpen(false) }}
                      >
                        {rel.name}
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-3 text-xs text-text-muted text-center">未找到匹配的关系</div>
                  )}
                </div>
              )}
            </div>
            <Button size="sm" className="h-8 gap-1.5 bg-accent-purple text-xs hover:bg-accent-purple/90" onClick={() => setRelationCreateDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />新建关系
            </Button>
          </>
        )}
        {isPropertiesPage && id && (
          <>
            <div className="relative w-52">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <Input
                placeholder="搜索属性..."
                value={propertySearchQuery}
                onChange={(e) => setPropertySearchQuery(e.target.value)}
                onFocus={() => setPropertySearchOpen(true)}
                onBlur={() => setTimeout(() => setPropertySearchOpen(false), 200)}
                className="h-8 border-border bg-bg-tertiary pl-8 pr-8 text-xs text-text-primary placeholder:text-text-muted"
              />
              {propertySearchQuery && (
                <button
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-secondary"
                  onClick={() => setPropertySearchQuery('')}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
              {propertySearchOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 rounded-md border border-border bg-bg-secondary shadow-lg z-50 max-h-60 overflow-y-auto">
                  {propertySearchResults.length > 0 ? (
                    propertySearchResults.map((prop) => (
                      <button
                        key={prop.id}
                        className="w-full text-left px-3 py-1.5 text-xs text-text-primary hover:bg-bg-hover"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setPropertySearchQuery(prop.name); setPropertySearchOpen(false) }}
                      >
                        {prop.name}
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-3 text-xs text-text-muted text-center">未找到匹配的属性</div>
                  )}
                </div>
              )}
            </div>
            <Button size="sm" className="h-8 gap-1.5 bg-accent-purple text-xs hover:bg-accent-purple/90" onClick={() => setPropertyCreateDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />新建属性
            </Button>
          </>
        )}
        {isActionTypesPage && id && (
          <Button size="sm" className="h-8 gap-1.5 bg-accent-orange text-xs hover:bg-accent-orange/90" onClick={() => setActionTypeCreateDialogOpen(true)}>
            <Plus className="h-3.5 w-3.5" />新建动作
          </Button>
        )}
        {isInferenceRulesPage && id && (
          <Button size="sm" className="h-8 gap-1.5 bg-accent-purple text-xs hover:bg-accent-purple/90" onClick={() => setInferenceRuleCreateDialogOpen(true)}>
            <Plus className="h-3.5 w-3.5" />新建规则
          </Button>
        )}
        {id && isClassesPage && (
          <Button
            size="sm"
            className="h-8 gap-1.5 bg-accent-purple text-xs hover:bg-accent-purple/90"
            onClick={() => setCreateDialogOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            New Class
          </Button>
        )}
        {isReasoningPage && id && (
          <div className="flex items-center gap-1.5">
            <Select value={reasoningReasoner} onValueChange={setReasoningReasoner}>
              <SelectTrigger className="h-8 border-border bg-bg-tertiary text-xs text-text-primary w-[120px] focus:ring-1 focus:ring-accent-purple/30">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-border bg-bg-tertiary">
                {["HermiT", "Openllet", "Pellet", "JFact", "ELK"].map((r) => (
                  <SelectItem key={r} value={r} className="text-xs">{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              className={`h-8 gap-1.5 text-xs ${reasoningRunning ? 'bg-accent-red hover:bg-accent-red/90' : 'bg-accent-purple hover:bg-accent-purple/90'}`}
              onClick={() => reasoningRunning ? setReasoningRunning(false) : triggerReasoning()}>
              <Zap className="h-3.5 w-3.5" />
              {reasoningRunning ? '停止引擎' : '启动引擎'}
            </Button>
          </div>
        )}
        {isValidationPage && id && (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs bg-accent-green hover:bg-accent-green/90"
              onClick={() => triggerValidation()}>
              <Shield className="h-3.5 w-3.5" />
              启动校验
            </Button>
          </div>
        )}
        <Button variant="ghost" size="icon" className="h-8 w-8 text-text-secondary hover:text-text-primary" onClick={() => id && navigate(`/ontologies/${id}/search`)} title="全局搜索 (Cmd+K)">
          <Search className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-text-secondary hover:text-text-primary">
          <Bell className="h-4 w-4" />
        </Button>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-accent-purple to-accent-blue text-xs font-semibold text-white">
          G
        </div>
      </div>

      <CreateClassDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} />
    </header>
  )
}
