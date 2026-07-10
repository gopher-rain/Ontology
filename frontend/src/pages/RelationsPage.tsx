import { useEffect, useState, useRef, Fragment } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import type { Relation, RelationProperty, RelationEndpoint, RestrictionType, EndpointRestriction } from '@/types'
import { RESTRICTION_TYPE_LABELS } from '@/types'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Plus, Search, Pencil, Trash2, ArrowLeftRight, ChevronRight, ChevronDown, Box } from 'lucide-react'
import { getIconComponentByName } from '@/lib/icon-utils'

const RELATION_PROPERTIES: { value: RelationProperty; label: string; desc: string }[] = [
  { value: 'Functional', label: 'Functional', desc: '每个主体最多关联一个客体' },
  { value: 'InvFunc', label: 'Inverse Functional', desc: '每个客体最多被一个主体关联' },
  { value: 'Transitive', label: 'Transitive', desc: '若 A→B 且 B→C，则 A→C' },
  { value: 'Symmetric', label: 'Symmetric', desc: '若 A→B，则 B→A' },
  { value: 'Asymmetric', label: 'Asymmetric', desc: '若 A→B，则不能 B→A' },
  { value: 'Reflexive', label: 'Reflexive', desc: '每个实例必须关联自身' },
]

const DEFAULT_FORM = {
  name: '',
  description: '',
  properties: [] as RelationProperty[],
  inverseRelationId: '',
}

export default function RelationsPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)
  const relations = useOntologyStore((s) => s.relations)
  const classes = useOntologyStore((s) => s.classes)
  const relationSearchQuery = useOntologyStore((s) => s.relationSearchQuery)
  const setRelationSearchQuery = useOntologyStore((s) => s.setRelationSearchQuery)
  const relationClassFilter = useOntologyStore((s) => s.relationClassFilter)
  const setRelationClassFilter = useOntologyStore((s) => s.setRelationClassFilter)
  const relationCreateDialogOpen = useOntologyStore((s) => s.relationCreateDialogOpen)
  const setRelationCreateDialogOpen = useOntologyStore((s) => s.setRelationCreateDialogOpen)
  const addRelation = useOntologyStore((s) => s.addRelation)
  const updateRelation = useOntologyStore((s) => s.updateRelation)
  const deleteRelation = useOntologyStore((s) => s.deleteRelation)

  const [search, setSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [classSearch, setClassSearch] = useState('')
  const [collapsedClasses, setCollapsedClasses] = useState<Set<string>>(new Set())
  const [leftPanelWidth, setLeftPanelWidth] = useState(224)
  const [resizing, setResizing] = useState(false)

  const [name, setName] = useState(DEFAULT_FORM.name)
  const [description, setDescription] = useState(DEFAULT_FORM.description)
  const [endpoints, setEndpoints] = useState<RelationEndpoint[]>([{ sourceClassId: '', targetClassId: '' }])
  const [properties, setProperties] = useState<RelationProperty[]>(DEFAULT_FORM.properties)
  const [inverseRelationId, setInverseRelationId] = useState(DEFAULT_FORM.inverseRelationId)

  // 端点约束
  interface TempRestriction {
    key: string
    type: RestrictionType
    cardinality: string
    value: string
  }
  const [epRestrictions, setEpRestrictions] = useState<Record<number, TempRestriction[]>>({})
  const [expandedEpIdx, setExpandedEpIdx] = useState<number | null>(null)

  const addEpRestriction = (epIdx: number) => {
    setEpRestrictions((prev) => ({
      ...prev,
      [epIdx]: [...(prev[epIdx] || []), { key: `r-${Date.now()}`, type: 'someValuesFrom' as RestrictionType, cardinality: '', value: '' }],
    }))
  }
  const updateEpRestriction = (epIdx: number, key: string, updates: Partial<TempRestriction>) => {
    setEpRestrictions((prev) => ({
      ...prev,
      [epIdx]: (prev[epIdx] || []).map((r) => (r.key === key ? { ...r, ...updates } : r)),
    }))
  }
  const removeEpRestriction = (epIdx: number, key: string) => {
    setEpRestrictions((prev) => ({
      ...prev,
      [epIdx]: (prev[epIdx] || []).filter((r) => r.key !== key),
    }))
  }

  useEffect(() => { if (id) selectOntologyFromApi(id) }, [id, selectOntologyFromApi])
  useEffect(() => { if (relationCreateDialogOpen) { openCreate(); setRelationCreateDialogOpen(false) } }, [relationCreateDialogOpen])
  const isEdit = !!editingId

  const filtered = (relations || []).filter((r) => {
    if (!relationSearchQuery) return true
    const q = relationSearchQuery.toLowerCase()
    return r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
  }).filter((r) => {
    if (relationClassFilter === 'all') return true
    return (r.endpoints || []).some((ep) => ep.sourceClassId === relationClassFilter || ep.targetClassId === relationClassFilter)
  })
  const getClassName = (clsId: string) => classes.find((c) => c.id === clsId)?.label || classes.find((c) => c.id === clsId)?.name || clsId

  // 类树
  const filteredClasses = classes.filter((c) => {
    if (!classSearch.trim()) return true
    const q = classSearch.toLowerCase()
    return c.name.toLowerCase().includes(q) || (c.label && c.label.toLowerCase().includes(q))
  })
  const classTree = (() => {
    const roots = filteredClasses.filter((c) => !c.parentClassId)
    const children = filteredClasses.filter((c) => c.parentClassId)
    const build = (parent: any): any => ({ ...parent, children: children.filter((c) => c.parentClassId === parent.id).map(build) })
    return roots.map(build)
  })()
  const relationCountByClass: Record<string, number> = {}
  ;(relations || []).forEach((r) => { r.endpoints?.forEach((ep) => { relationCountByClass[ep.sourceClassId] = (relationCountByClass[ep.sourceClassId] || 0) + 1; relationCountByClass[ep.targetClassId] = (relationCountByClass[ep.targetClassId] || 0) + 1 }) })
  const renderClassTree = (nodes: any[], depth: number = 0): React.ReactNode[] => {
    return nodes.flatMap((cls) => {
      const IconComp = getIconComponentByName(cls.icon) || Box
      const count = relationCountByClass[cls.id] || 0
      const isSelected = relationClassFilter === cls.id
      const hasChildren = cls.children && cls.children.length > 0
      const isCollapsed = collapsedClasses.has(cls.id)
      const result = [
        <button key={cls.id} onClick={() => setRelationClassFilter(relationClassFilter === cls.id ? 'all' : cls.id)}
          className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${isSelected ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
          style={{ paddingLeft: `${12 + depth * 16}px` }}
        >
          {hasChildren ? (
            <button onClick={(e) => { e.stopPropagation(); setCollapsedClasses((prev) => { const next = new Set(prev); if (next.has(cls.id)) next.delete(cls.id); else next.add(cls.id); return next }) }} className="rounded p-0.5 text-text-muted hover:text-text-secondary shrink-0">
              {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          ) : <div className="w-4 shrink-0" />}
          <div className={`flex h-6 w-6 items-center justify-center rounded text-xs ${isSelected ? 'bg-accent-purple/20' : 'bg-bg-tertiary'}`}>
            <IconComp className="h-3.5 w-3.5" style={{ color: cls.iconColor }} />
          </div>
          <span className="flex-1 text-left truncate">{cls.label || cls.name}</span>
          <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted">{count}</Badge>
        </button>,
      ]
      if (hasChildren && !isCollapsed) result.push(...renderClassTree(cls.children, depth + 1))
      return result
    })
  }

  const addEndpoint = () => setEndpoints([...endpoints, { sourceClassId: '', targetClassId: '' }])
  const updateEndpoint = (i: number, u: Partial<RelationEndpoint>) => setEndpoints(endpoints.map((ep, j) => j === i ? { ...ep, ...u } : ep))
  const removeEndpoint = (i: number) => { if (endpoints.length <= 1) return; setEndpoints(endpoints.filter((_, j) => j !== i)) }

  const resetForm = () => {
    setName(DEFAULT_FORM.name); setDescription(DEFAULT_FORM.description)
    setEndpoints([{ sourceClassId: '', targetClassId: '' }])
    setProperties(DEFAULT_FORM.properties); setInverseRelationId(DEFAULT_FORM.inverseRelationId)
    setEpRestrictions({}); setExpandedEpIdx(null)
    setEditingId(null)
  }
  const openCreate = () => { resetForm(); setDialogOpen(true) }
  const openEdit = (rel: Relation) => {
    setEditingId(rel.id); setName(rel.name); setDescription(rel.description)
    setEndpoints((rel.endpoints || []).length > 0 ? (rel.endpoints || []).map((ep) => ({ ...ep })) : [{ sourceClassId: '', targetClassId: '' }])
    setProperties(rel.properties); setInverseRelationId(rel.inverseRelationId || '')
    // 加载端点约束
    const rMap: Record<number, TempRestriction[]> = {}
    ;(rel.endpoints || []).forEach((ep, i) => {
      if (ep.restrictions && ep.restrictions.length > 0) {
        rMap[i] = ep.restrictions.map((r) => ({ key: r.id, type: r.type, cardinality: r.cardinality?.toString() || '', value: r.value || '' }))
      }
    })
    setEpRestrictions(rMap)
    setDialogOpen(true)
  }

  const handleSubmit = () => {
    if (!name.trim() || !id) return
    const validEndpoints = endpoints
      .filter((ep) => ep.sourceClassId && ep.targetClassId)
      .map((ep, i) => {
        const origIdx = endpoints.findIndex((e) => e === ep)
        const tempRestrs = epRestrictions[origIdx] || []
        return {
          ...ep,
          restrictions: tempRestrs.filter((r) => r.type).map((r) => ({
            id: r.key,
            type: r.type,
            cardinality: r.cardinality ? Number(r.cardinality) : undefined,
            value: r.value || undefined,
          })) as EndpointRestriction[],
        }
      })
    const data = {
      ontologyId: id, name: name.trim(), description: description.trim(),
      endpoints: validEndpoints, properties,
      inverseRelationId: inverseRelationId || undefined,
      domainClassIds: [], rangeClassIds: [],
    }
    if (isEdit) updateRelation(editingId!, data); else addRelation(data)
    resetForm(); setDialogOpen(false)
  }

  const handleDelete = () => { if (deleteId) { deleteRelation(deleteId); setDeleteId(null) } }
  const handleOpenChange = (open: boolean) => { if (!open) resetForm(); setDialogOpen(open) }
  const toggleProperty = (prop: RelationProperty) => setProperties((prev) => prev.includes(prop) ? prev.filter((p) => p !== prop) : [...prev, prop])

  const resizeRef = useRef({ startX: 0, startWidth: 0 })
  const handleResizeStart = (e: React.MouseEvent) => { e.preventDefault(); resizeRef.current = { startX: e.clientX, startWidth: leftPanelWidth }; setResizing(true) }
  useEffect(() => {
    if (!resizing) return
    const onMove = (e: MouseEvent) => setLeftPanelWidth(Math.max(160, Math.min(500, resizeRef.current.startWidth + (e.clientX - resizeRef.current.startX))))
    const onUp = () => setResizing(false)
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
  }, [resizing])

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-1 min-h-0 gap-0">
        {/* 左侧：类树 */}
        <div style={{ width: leftPanelWidth }} className="shrink-0 border-r border-border bg-bg-secondary flex flex-col rounded-l-lg min-h-0">
          <div className="px-3 py-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-text-muted" />
              <Input placeholder="筛选类..." value={classSearch} onChange={(e) => setClassSearch(e.target.value)} className="h-7 border-border bg-bg-tertiary pl-7 text-xs" />
            </div>
          </div>
          <ScrollArea className="flex-1 overflow-hidden">
            <div className="p-2 space-y-0.5">
              <button onClick={() => setRelationClassFilter('all')}
                className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${relationClassFilter === 'all' ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
              >
                <div className={`flex h-6 w-6 items-center justify-center rounded text-xs ${relationClassFilter === 'all' ? 'bg-accent-purple/20' : 'bg-bg-tertiary'}`}><Box className="h-3.5 w-3.5" /></div>
                <span className="flex-1 text-left">全部</span>
                <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted">{relations.length}</Badge>
              </button>
              {renderClassTree(classTree)}
            </div>
          </ScrollArea>
        </div>
        <div onMouseDown={handleResizeStart} className={`w-px cursor-col-resize shrink-0 transition-colors ${resizing ? 'bg-accent-blue' : 'hover:bg-accent-blue/40'}`} />

        {/* 右侧：关系表格 */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="flex-1 overflow-auto rounded-r-lg border border-border bg-bg-secondary">
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs text-text-muted">关系</TableHead>
              <TableHead className="text-xs text-text-muted">描述</TableHead>
              <TableHead className="text-xs text-text-muted">主体 → 客体</TableHead>
              <TableHead className="text-xs text-text-muted">属性</TableHead>
              <TableHead className="text-xs text-text-muted">反向关系</TableHead>
              <TableHead className="text-right text-xs text-text-muted w-[80px]">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((r) => (
              <TableRow key={r.id} className="border-border hover:bg-bg-hover">
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-purple/15 text-xs text-accent-purple"><ArrowLeftRight className="h-3.5 w-3.5" /></div>
                    <span className="text-sm font-medium text-text-primary">{r.name}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-text-secondary max-w-[260px] truncate">{r.description || '—'}</TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    {(r.endpoints || []).map((ep, i) => (
                      <Badge key={i} variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{getClassName(ep.sourceClassId)} → {getClassName(ep.targetClassId)}</Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  {r.properties?.length > 0 ? (
                    <div className="flex flex-wrap gap-1">{(r.properties || []).map((p) => (<Badge key={p} variant="outline" className="border-accent-cyan/30 bg-accent-cyan/10 text-[10px] text-accent-cyan">{p}</Badge>))}</div>
                  ) : <span className="text-text-muted text-xs">—</span>}
                </TableCell>
                <TableCell>
                  {r.inverseRelationId ? (
                    <Badge variant="outline" className="border-border bg-bg-tertiary text-xs text-text-secondary">{relations.find((rel) => rel.id === r.inverseRelationId)?.name || r.inverseRelationId}</Badge>
                  ) : <span className="text-text-muted text-xs">—</span>}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-text-primary" onClick={() => openEdit(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-accent-red" onClick={() => setDeleteId(r.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && <TableRow><TableCell colSpan={6} className="py-20 text-center text-text-muted">{relationSearchQuery || relationClassFilter !== 'all' ? '未找到匹配的关系' : '暂无关系定义'}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="border-border bg-bg-secondary sm:max-w-[560px]" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader><DialogTitle className="text-text-primary">{isEdit ? '编辑关系' : '新建关系'}</DialogTitle></DialogHeader>
          <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1 pl-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-text-secondary text-xs">名称 <span className="text-accent-red">*</span></Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：hasTask" className="border-border bg-bg-tertiary text-text-primary text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-text-secondary text-xs">反向关系 (Inverse Of)</Label>
                <Select value={inverseRelationId} onValueChange={setInverseRelationId}>
                  <SelectTrigger className="border-border bg-bg-tertiary text-text-primary text-sm h-9 min-w-[180px]"><SelectValue placeholder="无" /></SelectTrigger>
                  <SelectContent className="border-border bg-bg-tertiary">
                    <SelectItem value="none">无</SelectItem>
                    {relations.filter((r) => r.id !== editingId).map((r) => (
                      <SelectItem key={r.id} value={r.id}>{r.name} ({getClassName(r.endpoints[0]?.sourceClassId)} → {getClassName(r.endpoints[0]?.targetClassId)})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-text-secondary text-xs">描述</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="描述这个关系的含义" className="min-h-[60px] border-border bg-bg-tertiary text-text-primary text-sm" />
            </div>

            {/* 主体/客体列表 */}
            <div className="space-y-2">
              <Label className="text-text-secondary text-xs font-medium">Subject / Object</Label>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-bg-tertiary">
                        <th className="px-3 py-2 text-left font-medium text-text-muted">主体</th>
                        <th className="px-3 py-2 text-center font-medium text-text-muted w-8"></th>
                        <th className="px-3 py-2 text-left font-medium text-text-muted">客体</th>
                        <th className="px-3 py-2 text-center font-medium text-text-muted w-10">约束</th>
                        <th className="px-3 py-2 text-center font-medium text-text-muted w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {endpoints.map((ep, index) => {
                        const restrs = epRestrictions[index] || []
                        const isExpanded = expandedEpIdx === index
                        return (
                        <Fragment key={index}>
                        <tr className="border-b border-border last:border-0">
                          <td className="px-3 py-1.5">
                            <Select value={ep.sourceClassId} onValueChange={(v) => updateEndpoint(index, { sourceClassId: v })}>
                              <SelectTrigger className="border-0 bg-transparent text-text-primary text-xs h-6 px-0 min-w-[120px] focus:ring-0"><SelectValue placeholder="主体" /></SelectTrigger>
                              <SelectContent className="border-border bg-bg-tertiary">{classes.map((c) => (<SelectItem key={c.id} value={c.id}>{c.label || c.name}</SelectItem>))}</SelectContent>
                            </Select>
                          </td>
                          <td className="px-1 py-1.5 text-center"><span className="text-text-muted">→</span></td>
                          <td className="px-3 py-1.5">
                            <Select value={ep.targetClassId} onValueChange={(v) => updateEndpoint(index, { targetClassId: v })}>
                              <SelectTrigger className="border-0 bg-transparent text-text-primary text-xs h-6 px-0 min-w-[120px] focus:ring-0"><SelectValue placeholder="客体" /></SelectTrigger>
                              <SelectContent className="border-border bg-bg-tertiary">{classes.map((c) => (<SelectItem key={c.id} value={c.id}>{c.label || c.name}</SelectItem>))}</SelectContent>
                            </Select>
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <button
                              onClick={() => setExpandedEpIdx(isExpanded ? null : index)}
                              className={`rounded px-1.5 py-0.5 text-[10px] ${restrs.length > 0 ? 'text-accent-purple bg-accent-purple/10' : 'text-text-muted hover:text-text-secondary'}`}
                            >
                              {restrs.length > 0 ? `+${restrs.length}` : '+'}
                            </button>
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <button onClick={() => removeEndpoint(index)} disabled={endpoints.length <= 1} className="rounded p-0.5 text-text-muted hover:text-accent-red disabled:opacity-30"><Trash2 className="h-3 w-3" /></button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr key={`r-${index}`} className="border-b border-border bg-accent-purple/5">
                            <td colSpan={5} className="px-4 py-2">
                              <div className="space-y-1.5">
                                <p className="text-[10px] text-text-muted">对此端点的 OWL 约束（作用于主体类）</p>
                                {restrs.map((r) => {
                                  const needsCardinality = r.type === 'minCardinality' || r.type === 'maxCardinality' || r.type === 'exactCardinality'
                                  const needsValue = r.type === 'hasValue'
                                  return (
                                    <div key={r.key} className="flex items-center gap-2">
                                      <Select value={r.type} onValueChange={(v) => updateEpRestriction(index, r.key, { type: v as RestrictionType })}>
                                        <SelectTrigger className="h-7 border-border bg-bg-tertiary text-xs min-w-[140px]">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="border-border bg-bg-tertiary">
                                          {(Object.keys(RESTRICTION_TYPE_LABELS) as RestrictionType[]).map((t) => (
                                            <SelectItem key={t} value={t}>{RESTRICTION_TYPE_LABELS[t]}</SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                      {needsCardinality && (
                                        <Input type="number" min="0" value={r.cardinality} onChange={(e) => updateEpRestriction(index, r.key, { cardinality: e.target.value })}
                                          className="h-7 w-20 border-border bg-bg-tertiary text-xs" placeholder="数量" />
                                      )}
                                      {needsValue && (
                                        <Input value={r.value} onChange={(e) => updateEpRestriction(index, r.key, { value: e.target.value })}
                                          className="h-7 w-32 border-border bg-bg-tertiary text-xs" placeholder="固定值" />
                                      )}
                                      <button onClick={() => removeEpRestriction(index, r.key)} className="rounded p-0.5 text-text-muted hover:text-accent-red shrink-0">
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                  )
                                })}
                                <Button type="button" variant="ghost" size="sm" className="h-6 gap-1 text-[10px] text-text-muted hover:text-accent-purple"
                                  onClick={() => addEpRestriction(index)}>
                                  <Plus className="h-3 w-3" />添加约束
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )}
                        </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <Button type="button" variant="outline" className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover" onClick={addEndpoint}><Plus className="h-3.5 w-3.5" />添加</Button>
            </div>

            <Separator className="bg-border" />

            {/* 关系属性 */}
            <div className="space-y-2">
              <Label className="text-text-secondary text-xs font-medium">关系属性 (Relation Properties)</Label>
              <div className="grid grid-cols-2 gap-1.5">
                {RELATION_PROPERTIES.map((prop) => (
                  <label key={prop.value} className="flex items-start gap-2 cursor-pointer rounded-lg border border-border bg-bg-tertiary p-2.5 hover:bg-bg-hover">
                    <Checkbox checked={properties.includes(prop.value)} onCheckedChange={() => toggleProperty(prop.value)} className="mt-0.5" />
                    <div className="space-y-0.5"><span className="text-xs text-text-primary">{prop.label}</span><p className="text-[10px] text-text-muted">{prop.desc}</p></div>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button className="bg-accent-purple hover:bg-accent-purple/90" onClick={handleSubmit} disabled={!name.trim()}>{isEdit ? '保存' : '创建'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="border-border bg-bg-secondary">
          <AlertDialogHeader><AlertDialogTitle className="text-text-primary">确认删除</AlertDialogTitle><AlertDialogDescription className="text-text-muted">确定要删除关系「{relations.find((r) => r.id === deleteId)?.name}」吗？</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="border-border bg-bg-tertiary text-text-secondary hover:bg-bg-hover">取消</AlertDialogCancel><AlertDialogAction className="bg-accent-red hover:bg-accent-red/90" onClick={handleDelete}>删除</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}