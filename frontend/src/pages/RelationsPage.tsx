import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import type { Relation, RelationProperty, RelationEndpoint } from '@/types'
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
import { Plus, Search, Pencil, Trash2, ArrowLeftRight } from 'lucide-react'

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
  const selectOntology = useOntologyStore((s) => s.selectOntology)
  const relations = useOntologyStore((s) => s.relations)
  const classes = useOntologyStore((s) => s.classes)
  const addRelation = useOntologyStore((s) => s.addRelation)
  const updateRelation = useOntologyStore((s) => s.updateRelation)
  const deleteRelation = useOntologyStore((s) => s.deleteRelation)

  const [search, setSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const [name, setName] = useState(DEFAULT_FORM.name)
  const [description, setDescription] = useState(DEFAULT_FORM.description)
  const [endpoints, setEndpoints] = useState<RelationEndpoint[]>([{ sourceClassId: '', targetClassId: '' }])
  const [properties, setProperties] = useState<RelationProperty[]>(DEFAULT_FORM.properties)
  const [inverseRelationId, setInverseRelationId] = useState(DEFAULT_FORM.inverseRelationId)

  useEffect(() => { if (id) selectOntology(id) }, [id, selectOntology])
  const isEdit = !!editingId

  const filtered = relations.filter((r) => {
    if (!search) return true
    const q = search.toLowerCase()
    return r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
  })
  const getClassName = (clsId: string) => classes.find((c) => c.id === clsId)?.label || classes.find((c) => c.id === clsId)?.name || clsId

  const addEndpoint = () => setEndpoints([...endpoints, { sourceClassId: '', targetClassId: '' }])
  const updateEndpoint = (i: number, u: Partial<RelationEndpoint>) => setEndpoints(endpoints.map((ep, j) => j === i ? { ...ep, ...u } : ep))
  const removeEndpoint = (i: number) => { if (endpoints.length <= 1) return; setEndpoints(endpoints.filter((_, j) => j !== i)) }

  const resetForm = () => {
    setName(DEFAULT_FORM.name); setDescription(DEFAULT_FORM.description)
    setEndpoints([{ sourceClassId: '', targetClassId: '' }])
    setProperties(DEFAULT_FORM.properties); setInverseRelationId(DEFAULT_FORM.inverseRelationId)
    setEditingId(null)
  }
  const openCreate = () => { resetForm(); setDialogOpen(true) }
  const openEdit = (rel: Relation) => {
    setEditingId(rel.id); setName(rel.name); setDescription(rel.description)
    setEndpoints(rel.endpoints.length > 0 ? rel.endpoints.map((ep) => ({ ...ep })) : [{ sourceClassId: '', targetClassId: '' }])
    setProperties(rel.properties); setInverseRelationId(rel.inverseRelationId || '')
    setDialogOpen(true)
  }

  const handleSubmit = () => {
    if (!name.trim() || !id) return
    const validEndpoints = endpoints.filter((ep) => ep.sourceClassId && ep.targetClassId)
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

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-6 flex items-center justify-between">
        <div><h1 className="text-lg font-semibold text-text-primary">Relations</h1><p className="mt-0.5 text-xs text-text-muted">定义类之间的对象属性（Object Properties）</p></div>
        <div className="flex items-center gap-3">
          <div className="relative w-60">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <Input placeholder="搜索关系..." value={search} onChange={(e) => setSearch(e.target.value)} className="border-border bg-bg-tertiary pl-9 text-sm" />
          </div>
          <Button className="gap-1.5 bg-accent-purple hover:bg-accent-purple/90" onClick={openCreate}><Plus className="h-4 w-4" />新建关系</Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-border bg-bg-secondary">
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
                    {r.endpoints.map((ep, i) => (
                      <Badge key={i} variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{getClassName(ep.sourceClassId)} → {getClassName(ep.targetClassId)}</Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  {r.properties.length > 0 ? (
                    <div className="flex flex-wrap gap-1">{r.properties.map((p) => (<Badge key={p} variant="outline" className="border-accent-cyan/30 bg-accent-cyan/10 text-[10px] text-accent-cyan">{p}</Badge>))}</div>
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
            {filtered.length === 0 && <TableRow><TableCell colSpan={6} className="py-20 text-center text-text-muted">{search ? '未找到匹配的关系' : '暂无关系定义'}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="border-border bg-bg-secondary sm:max-w-[560px]" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader><DialogTitle className="text-text-primary">{isEdit ? '编辑关系' : '新建关系'}</DialogTitle></DialogHeader>
          <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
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
                        <th className="px-3 py-2 text-center font-medium text-text-muted w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {endpoints.map((ep, index) => (
                        <tr key={index} className="border-b border-border last:border-0">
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
                            <button onClick={() => removeEndpoint(index)} disabled={endpoints.length <= 1} className="rounded p-0.5 text-text-muted hover:text-accent-red disabled:opacity-30"><Trash2 className="h-3 w-3" /></button>
                          </td>
                        </tr>
                      ))}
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