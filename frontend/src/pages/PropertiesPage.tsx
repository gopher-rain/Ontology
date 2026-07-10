import React, { useEffect, useState, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import type { DataType, PropertyConstraint, PropertyClassBinding } from '@/types'
import { DATA_TYPE_LABELS } from '@/types'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Plus, Search, Pencil, Trash2, SlidersHorizontal, ChevronRight, ChevronDown, Box } from 'lucide-react'
import { ScrollArea } from '@/components/ui/scroll-area'
import { getIconComponentByName } from '@/lib/icon-utils'

const DATA_TYPES: DataType[] = ['text', 'integer', 'decimal', 'boolean', 'date', 'datetime']
const dataTypeColors: Record<string, string> = { text: 'bg-accent-purple/15 text-accent-purple', integer: 'bg-accent-green/15 text-accent-green', decimal: 'bg-accent-cyan/15 text-accent-cyan', boolean: 'bg-accent-red/15 text-accent-red', date: 'bg-accent-yellow/15 text-accent-yellow', datetime: 'bg-accent-yellow/15 text-accent-yellow' }
const dataTypeIcons: Record<string, string> = { text: 'T', integer: '#', decimal: '#', boolean: '◉', date: 'D', datetime: 'DT' }
const DEFAULT_BINDING: PropertyClassBinding = { classId: '', required: false }
const DEFAULT_FORM = { name: '', description: '', dataType: 'text' as DataType }

function constraintSummary(c?: PropertyConstraint): string[] | null {
  if (!c) return null
  const parts: string[] = []
  if (c.minLength != null) parts.push(`最小长度:${c.minLength}`)
  if (c.maxLength != null) parts.push(`最大长度:${c.maxLength}`)
  if (c.pattern) parts.push(`模式:${c.pattern}`)
  if (c.minValue != null) parts.push(`≥${c.minValue}`)
  if (c.maxValue != null) parts.push(`≤${c.maxValue}`)
  if (c.minDate) parts.push(`≥${c.minDate}`)
  if (c.maxDate) parts.push(`≤${c.maxDate}`)
  if (c.enumValues?.length) parts.push(c.enumValues.join('/'))
  return parts.length > 0 ? parts : null
}

export default function PropertiesPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)
  const properties = useOntologyStore((s) => s.properties)
  const classes = useOntologyStore((s) => s.classes)
  const propertySearchQuery = useOntologyStore((s) => s.propertySearchQuery)
  const setPropertySearchQuery = useOntologyStore((s) => s.setPropertySearchQuery)
  const propertyCreateDialogOpen = useOntologyStore((s) => s.propertyCreateDialogOpen)
  const setPropertyCreateDialogOpen = useOntologyStore((s) => s.setPropertyCreateDialogOpen)
  const propertyClassFilter = useOntologyStore((s) => s.propertyClassFilter)
  const setPropertyClassFilter = useOntologyStore((s) => s.setPropertyClassFilter)
  const addProperty = useOntologyStore((s) => s.addProperty)
  const updateProperty = useOntologyStore((s) => s.updateProperty)
  const deleteProperty = useOntologyStore((s) => s.deleteProperty)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [classSearch, setClassSearch] = useState('')
  const [collapsedClasses, setCollapsedClasses] = useState<Set<string>>(new Set())
  const [leftPanelWidth, setLeftPanelWidth] = useState(224)
  const [resizing, setResizing] = useState(false)
  const [name, setName] = useState(DEFAULT_FORM.name)
  const [description, setDescription] = useState(DEFAULT_FORM.description)
  const [dataType, setDataType] = useState<DataType>(DEFAULT_FORM.dataType)
  const [bindings, setBindings] = useState<PropertyClassBinding[]>([{ ...DEFAULT_BINDING }])
  const [expandedBinding, setExpandedBinding] = useState<number | null>(null)

  useEffect(() => { if (id) selectOntologyFromApi(id) }, [id, selectOntologyFromApi])
  useEffect(() => { if (propertyCreateDialogOpen) { openCreate(); setPropertyCreateDialogOpen(false) } }, [propertyCreateDialogOpen])
  const isEdit = !!editingId
  const filtered = properties.filter((p) => { if (!propertySearchQuery) return true; const q = propertySearchQuery.toLowerCase(); return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) }).filter((p) => {
    if (propertyClassFilter === 'all') return true
    return p.bindings.some((b: any) => b.classId === propertyClassFilter)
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
  const propCountByClass: Record<string, number> = {}
  properties.forEach((p) => { p.bindings.forEach((b: any) => { propCountByClass[b.classId] = (propCountByClass[b.classId] || 0) + 1 }) })
  const renderClassTree = (nodes: any[], depth: number = 0): React.ReactNode[] => {
    return nodes.flatMap((cls) => {
      const IconComp = getIconComponentByName(cls.icon) || Box
      const count = propCountByClass[cls.id] || 0
      const isSelected = propertyClassFilter === cls.id
      const hasChildren = cls.children && cls.children.length > 0
      const isCollapsed = collapsedClasses.has(cls.id)
      const result = [
        <button key={cls.id} onClick={() => setPropertyClassFilter(propertyClassFilter === cls.id ? 'all' : cls.id)}
          className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${isSelected ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
          style={{ paddingLeft: `${12 + depth * 16}px` }}
        >
          {hasChildren ? (
            <span onClick={(e) => { e.stopPropagation(); setCollapsedClasses((prev) => { const next = new Set(prev); if (next.has(cls.id)) next.delete(cls.id); else next.add(cls.id); return next }) }} className="rounded p-0.5 text-text-muted hover:text-text-secondary shrink-0 cursor-pointer">
              {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </span>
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

  const resetForm = () => { setName(DEFAULT_FORM.name); setDescription(DEFAULT_FORM.description); setDataType(DEFAULT_FORM.dataType); setBindings([{ ...DEFAULT_BINDING }]); setExpandedBinding(null); setEditingId(null) }
  const openCreate = () => { resetForm(); setDialogOpen(true) }
  const openEdit = (prop: typeof properties[0]) => { setEditingId(prop.id); setName(prop.name); setDescription(prop.description); setDataType(prop.dataType); setBindings(prop.bindings.length > 0 ? prop.bindings.map((b) => ({ ...b })) : [{ ...DEFAULT_BINDING }]); setExpandedBinding(null); setDialogOpen(true) }
  const addBinding = () => setBindings([...bindings, { ...DEFAULT_BINDING }])
  const updateBinding = (i: number, u: Partial<PropertyClassBinding>) => setBindings(bindings.map((b, j) => j === i ? { ...b, ...u } : b))
  const removeBinding = (i: number) => { if (bindings.length <= 1) return; setBindings(bindings.filter((_, j) => j !== i)) }
  const toggleBindingConstraint = (i: number, key: keyof PropertyConstraint, value: any) => { const b = bindings[i]; const c = { ...b.constraints }; if (value === undefined || value === '' || value === null || (Array.isArray(value) && value.length === 0)) delete c[key]; else (c as any)[key] = value; updateBinding(i, { constraints: Object.keys(c).length > 0 ? c : undefined }) }
  const handleSubmit = () => { const vb = bindings.filter((b) => b.classId); if (!name.trim() || !id) return; const d = { ontologyId: id, name: name.trim(), description: description.trim(), dataType, bindings: vb }; if (isEdit) updateProperty(editingId!, d); else addProperty(d); resetForm(); setDialogOpen(false); setPage(1) }
  const handleDelete = () => { if (deleteId) { deleteProperty(deleteId); setDeleteId(null) } }
  const handleOpenChange = (open: boolean) => { if (!open) resetForm(); setDialogOpen(open) }

  const renderBindingBadges = (p: typeof properties[0]) => (
    <div className="flex flex-col gap-1">
      {p.bindings.map((b, i) => {
        const cs = constraintSummary(b.constraints)
        return (
          <div key={i} className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{getClassName(b.classId)}</Badge>
            {b.required && <span className="text-[10px] text-accent-red">*必填</span>}
            {b.defaultValue && <span className="text-[10px] text-text-muted">={b.defaultValue}</span>}
            {cs && cs.map((s, j) => (<Badge key={j} variant="outline" className="border-border bg-bg-tertiary text-[9px] text-text-muted">{s}</Badge>))}
          </div>
        )
      })}
    </div>
  )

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
      <div className="flex flex-1 min-h-0">
        {/* 左侧：类树 */}
        <div style={{ width: leftPanelWidth }} className="shrink-0 border-r border-border bg-bg-secondary flex flex-col min-h-0">
          <div className="px-3 py-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-text-muted" />
              <Input placeholder="筛选类..." value={classSearch} onChange={(e) => setClassSearch(e.target.value)} className="h-7 border-border bg-bg-tertiary pl-7 text-xs" />
            </div>
          </div>
          <ScrollArea className="flex-1 overflow-hidden">
            <div className="p-2 space-y-0.5">
              <button onClick={() => setPropertyClassFilter('all')} className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${propertyClassFilter === 'all' ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}>
                <div className={`flex h-6 w-6 items-center justify-center rounded text-xs ${propertyClassFilter === 'all' ? 'bg-accent-purple/20' : 'bg-bg-tertiary'}`}><Box className="h-3.5 w-3.5" /></div>
                <span className="flex-1 text-left">全部</span>
                <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted">{properties.length}</Badge>
              </button>
              {renderClassTree(classTree)}
            </div>
          </ScrollArea>
        </div>
        <div onMouseDown={handleResizeStart} className={`w-px cursor-col-resize shrink-0 transition-colors ${resizing ? 'bg-accent-blue' : 'hover:bg-accent-blue/40'}`} />

        {/* 右侧：属性表格 */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="flex-1 overflow-auto rounded-r-lg border border-border bg-bg-secondary">
        <Table>
          <TableHeader><TableRow className="border-border hover:bg-transparent"><TableHead className="text-xs text-text-muted">属性</TableHead><TableHead className="text-xs text-text-muted">描述</TableHead><TableHead className="text-xs text-text-muted">类型</TableHead><TableHead className="text-xs text-text-muted">适用主体 / 约束</TableHead><TableHead className="text-right text-xs text-text-muted w-[80px]">操作</TableHead></TableRow></TableHeader>
          <TableBody>
            {filtered.map((p) => (
              <TableRow key={p.id} className="border-border hover:bg-bg-hover">
                <TableCell><div className="flex items-center gap-2.5"><div className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-semibold ${dataTypeColors[p.dataType] ?? 'bg-gray-500/15 text-gray-400'}`}>{dataTypeIcons[p.dataType] ?? '?'}</div><span className="text-sm font-medium text-text-primary">{p.name}</span></div></TableCell>
                <TableCell className="text-sm text-text-secondary max-w-[200px] truncate">{p.description || '—'}</TableCell>
                <TableCell><Badge variant="outline" className={`border-0 text-xs ${dataTypeColors[p.dataType]}`}>{DATA_TYPE_LABELS[p.dataType as DataType]}</Badge></TableCell>
                <TableCell>{renderBindingBadges(p)}</TableCell>
                <TableCell className="text-right"><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-text-primary" onClick={() => openEdit(p)}><Pencil className="h-3.5 w-3.5" /></Button><Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-accent-red" onClick={() => setDeleteId(p.id)}><Trash2 className="h-3.5 w-3.5" /></Button></div></TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && <TableRow><TableCell colSpan={5} className="py-20 text-center text-text-muted">{propertySearchQuery || propertyClassFilter !== 'all' ? '未找到匹配的属性' : '暂无属性定义'}</TableCell></TableRow>}
          </TableBody>
        </Table>
        </div>
      </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="border-border bg-bg-secondary sm:max-w-[580px]" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader><DialogTitle className="text-text-primary">{isEdit ? '编辑属性' : '新建属性'}</DialogTitle></DialogHeader>
          <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1 pl-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label className="text-text-secondary text-xs">名称 <span className="text-accent-red">*</span></Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：title" className="border-border bg-bg-tertiary text-text-primary text-sm" /></div>
              <div className="space-y-1.5"><Label className="text-text-secondary text-xs">数据类型</Label><Select value={dataType} onValueChange={(v) => setDataType(v as DataType)}><SelectTrigger className="border-border bg-bg-tertiary text-text-primary text-sm h-9 min-w-[180px]"><SelectValue /></SelectTrigger><SelectContent className="border-border bg-bg-tertiary">{DATA_TYPES.map((t) => (<SelectItem key={t} value={t}>{DATA_TYPE_LABELS[t]}</SelectItem>))}</SelectContent></Select></div>
            </div>
            <div className="space-y-1.5"><Label className="text-text-secondary text-xs">描述</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="描述这个属性的含义" className="min-h-[60px] border-border bg-bg-tertiary text-text-primary text-sm" /></div>
            <Separator className="bg-border" />

            <div className="space-y-2">
              <Label className="text-text-secondary text-xs font-medium">适用主体</Label>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border bg-bg-tertiary"><th className="px-3 py-2 text-left font-medium text-text-muted">适用主体</th><th className="px-3 py-2 text-center font-medium text-text-muted w-14">必填</th><th className="px-3 py-2 text-left font-medium text-text-muted">默认值</th><th className="px-3 py-2 text-center font-medium text-text-muted w-16">约束</th><th className="px-3 py-2 text-center font-medium text-text-muted w-10"></th></tr></thead>
                  <tbody>
                    {bindings.map((b, i) => (
                      <React.Fragment key={i}>
                        <tr className="border-b border-border last:border-0">
                          <td className="px-3 py-1.5"><Select value={b.classId} onValueChange={(v) => updateBinding(i, { classId: v })}><SelectTrigger className="border-0 bg-transparent text-text-primary text-xs h-6 px-0 min-w-[120px] focus:ring-0"><SelectValue placeholder="选择类" /></SelectTrigger><SelectContent className="border-border bg-bg-tertiary">{classes.map((c) => (<SelectItem key={c.id} value={c.id}>{c.label || c.name}</SelectItem>))}</SelectContent></Select></td>
                          <td className="px-3 py-1.5 text-center"><Switch checked={b.required} onCheckedChange={(v) => updateBinding(i, { required: v })} className="scale-75" /></td>
                          <td className="px-3 py-1.5">{dataType === 'boolean' ? (<Switch checked={b.defaultValue === 'true'} onCheckedChange={(v) => updateBinding(i, { defaultValue: v ? 'true' : 'false' })} className="scale-75" />) : (<Input value={b.defaultValue || ''} onChange={(e) => updateBinding(i, { defaultValue: e.target.value || undefined })} type={dataType === 'integer' || dataType === 'decimal' ? 'number' : dataType === 'date' ? 'date' : dataType === 'datetime' ? 'datetime-local' : 'text'} placeholder="—" className="h-6 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0" />)}</td>
                          <td className="px-3 py-1.5 text-center"><button onClick={() => setExpandedBinding(expandedBinding === i ? null : i)} className="rounded p-0.5 text-text-muted hover:text-text-secondary"><SlidersHorizontal className="h-3 w-3" /></button></td>
                          <td className="px-3 py-1.5 text-center"><button onClick={() => removeBinding(i)} disabled={bindings.length <= 1} className="rounded p-0.5 text-text-muted hover:text-accent-red disabled:opacity-30"><Trash2 className="h-3 w-3" /></button></td>
                        </tr>
                        {b.constraints && Object.keys(b.constraints).length > 0 && expandedBinding !== i && (
                          <tr className="border-b border-border last:border-0"><td colSpan={5} className="px-3 py-1"><div className="flex flex-wrap gap-1">{b.constraints.minLength != null && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最小长度: {b.constraints.minLength}</span>)}{b.constraints.maxLength != null && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最大长度: {b.constraints.maxLength}</span>)}{b.constraints.pattern && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">模式: {b.constraints.pattern}</span>)}{b.constraints.minValue != null && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最小值: {b.constraints.minValue}</span>)}{b.constraints.maxValue != null && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最大值: {b.constraints.maxValue}</span>)}{b.constraints.minDate && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最早: {b.constraints.minDate}</span>)}{b.constraints.maxDate && (<span className="inline-flex items-center rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[9px] text-text-muted">最晚: {b.constraints.maxDate}</span>)}{b.constraints.enumValues && b.constraints.enumValues.length > 0 && (<span className="inline-flex items-center rounded border border-accent-purple/30 bg-accent-purple/10 px-1.5 py-0.5 text-[9px] text-accent-purple">{b.constraints.enumValues.join(' / ')}</span>)}</div></td></tr>
                        )}
                        {expandedBinding === i && (
                          <tr className="border-b border-border last:border-0"><td colSpan={5} className="px-3 py-2"><div className="space-y-2">{dataType === 'text' && (<div className="grid grid-cols-2 gap-2"><div><label className="text-[10px] text-text-muted">最小长度</label><Input type="number" value={b.constraints?.minLength ?? ''} onChange={(e) => toggleBindingConstraint(i, 'minLength', e.target.value ? Number(e.target.value) : undefined)} className="h-7 border-border bg-bg-secondary text-text-primary text-xs" placeholder="不限" /></div><div><label className="text-[10px] text-text-muted">最大长度</label><Input type="number" value={b.constraints?.maxLength ?? ''} onChange={(e) => toggleBindingConstraint(i, 'maxLength', e.target.value ? Number(e.target.value) : undefined)} className="h-7 border-border bg-bg-secondary text-text-primary text-xs" placeholder="不限" /></div></div>)}{dataType === 'text' && (<div><label className="text-[10px] text-text-muted">正则模式</label><Input value={b.constraints?.pattern ?? ''} onChange={(e) => toggleBindingConstraint(i, 'pattern', e.target.value || undefined)} className="h-7 border-border bg-bg-secondary text-text-primary font-mono text-xs" placeholder="例如：^[a-zA-Z0-9_]+$" /></div>)}{(dataType === 'integer' || dataType === 'decimal') && (<div className="grid grid-cols-2 gap-2"><div><label className="text-[10px] text-text-muted">最小值</label><Input type="number" step={dataType === 'integer' ? '1' : '0.01'} value={b.constraints?.minValue ?? ''} onChange={(e) => toggleBindingConstraint(i, 'minValue', e.target.value ? Number(e.target.value) : undefined)} className="h-7 border-border bg-bg-secondary text-text-primary text-xs" placeholder="不限" /></div><div><label className="text-[10px] text-text-muted">最大值</label><Input type="number" step={dataType === 'integer' ? '1' : '0.01'} value={b.constraints?.maxValue ?? ''} onChange={(e) => toggleBindingConstraint(i, 'maxValue', e.target.value ? Number(e.target.value) : undefined)} className="h-7 border-border bg-bg-secondary text-text-primary text-xs" placeholder="不限" /></div></div>)}{(dataType === 'date' || dataType === 'datetime') && (<div className="grid grid-cols-2 gap-2"><div><label className="text-[10px] text-text-muted">最早日期</label><Input type={dataType === 'date' ? 'date' : 'datetime-local'} value={b.constraints?.minDate ?? ''} onChange={(e) => toggleBindingConstraint(i, 'minDate', e.target.value || undefined)} className="h-7 border-border bg-bg-secondary text-text-primary text-xs" /></div><div><label className="text-[10px] text-text-muted">最晚日期</label><Input type={dataType === 'date' ? 'date' : 'datetime-local'} value={b.constraints?.maxDate ?? ''} onChange={(e) => toggleBindingConstraint(i, 'maxDate', e.target.value || undefined)} className="h-7 border-border bg-bg-secondary text-text-primary text-xs" /></div></div>)}<div><label className="text-[10px] text-text-muted">枚举值（逗号分隔）</label><Input value={b.constraints?.enumValues?.join(', ') ?? ''} onChange={(e) => { const raw = e.target.value; toggleBindingConstraint(i, 'enumValues', raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : undefined) }} className="h-7 border-border bg-bg-secondary text-text-primary text-xs" placeholder="例如：草稿, 审核中, 已发布" /></div></div></td></tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button type="button" variant="outline" className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover" onClick={addBinding}><Plus className="h-3.5 w-3.5" />添加</Button>
            </div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button><Button className="bg-accent-purple hover:bg-accent-purple/90" onClick={handleSubmit} disabled={!name.trim()}>{isEdit ? '保存' : '创建'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}><AlertDialogContent className="border-border bg-bg-secondary"><AlertDialogHeader><AlertDialogTitle className="text-text-primary">确认删除</AlertDialogTitle><AlertDialogDescription className="text-text-muted">确定要删除属性「{properties.find((p) => p.id === deleteId)?.name}」吗？</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-border bg-bg-tertiary text-text-secondary hover:bg-bg-hover">取消</AlertDialogCancel><AlertDialogAction className="bg-accent-red hover:bg-accent-red/90" onClick={handleDelete}>删除</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>
  )
}