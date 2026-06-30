import { useEffect, useState, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import type { Instance, DataType } from '@/types'
import { DATA_TYPE_LABELS } from '@/types'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Plus, Search, Pencil, Trash2, Box, ChevronRight, ChevronDown, Share2 } from 'lucide-react'
import { getIconComponentByName } from '@/lib/icon-utils'

const DEFAULT_FORM = {
  name: '',
  description: '',
  classId: '',
}

export default function InstancesListPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntology = useOntologyStore((s) => s.selectOntology)
  const instances = useOntologyStore((s) => s.instances)
  const classes = useOntologyStore((s) => s.classes)
  const properties = useOntologyStore((s) => s.properties)
  const relations = useOntologyStore((s) => s.relations)
  const instanceSearchQuery = useOntologyStore((s) => s.instanceSearchQuery)
  const setInstanceSearchQuery = useOntologyStore((s) => s.setInstanceSearchQuery)
  const instanceCreateDialogOpen = useOntologyStore((s) => s.instanceCreateDialogOpen)
  const setInstanceCreateDialogOpen = useOntologyStore((s) => s.setInstanceCreateDialogOpen)
  const instanceViewMode = useOntologyStore((s) => s.instanceViewMode)
  const instanceClassFilter = useOntologyStore((s) => s.instanceClassFilter)
  const setInstanceClassFilter = useOntologyStore((s) => s.setInstanceClassFilter)
  const addInstance = useOntologyStore((s) => s.addInstance)
  const updateInstance = useOntologyStore((s) => s.updateInstance)
  const deleteInstance = useOntologyStore((s) => s.deleteInstance)

  const [classSearch, setClassSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)
  const viewInst = viewId ? instances.find((i) => i.id === viewId) : null

  const [name, setName] = useState(DEFAULT_FORM.name)
  const [description, setDescription] = useState(DEFAULT_FORM.description)
  const [classId, setClassId] = useState(DEFAULT_FORM.classId)
  const [propValues, setPropValues] = useState<Record<string, unknown>>({})
  interface TempRelation { key: string; relationId: string; targetInstanceId: string }
  const [tempRelations, setTempRelations] = useState<TempRelation[]>([])

  useEffect(() => { if (id) selectOntology(id) }, [id, selectOntology])
  // 同步 TopBar 的创建按钮
  useEffect(() => { if (instanceCreateDialogOpen) { openCreate(); setInstanceCreateDialogOpen(false) } }, [instanceCreateDialogOpen])
  const isEdit = !!editingId

  const filteredInstances = useMemo(() => {
    return instances.filter((inst) => {
      if (instanceClassFilter !== 'all' && inst.classId !== instanceClassFilter) return false
      if (instanceSearchQuery) {
        const q = instanceSearchQuery.toLowerCase()
        if (!inst.name.toLowerCase().includes(q) && !inst.description.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [instances, instanceSearchQuery, instanceClassFilter])

  const getClassName = (clsId: string) => classes.find((c) => c.id === clsId)?.label || classes.find((c) => c.id === clsId)?.name || clsId

  // 左侧类列表筛选
  const filteredClasses = useMemo(() => {
    if (!classSearch.trim()) return classes
    const q = classSearch.toLowerCase()
    return classes.filter((c) => c.name.toLowerCase().includes(q) || (c.label && c.label.toLowerCase().includes(q)))
  }, [classes, classSearch])

  // 构建类树
  const classTree = useMemo(() => {
    const roots = filteredClasses.filter((c) => !c.parentClassId)
    const children = filteredClasses.filter((c) => c.parentClassId)
    const build = (parent: typeof classes[0]): any => ({
      ...parent,
      children: children.filter((c) => c.parentClassId === parent.id).map(build),
    })
    return roots.map(build)
  }, [filteredClasses])

  const [collapsedClasses, setCollapsedClasses] = useState<Set<string>>(new Set())

  const renderClassTree = (nodes: any[], depth: number = 0): React.ReactNode[] => {
    return nodes.flatMap((cls) => {
      const IconComp = getIconComponentByName(cls.icon) || Box
      const count = classInstanceCounts[cls.id] || 0
      const isSelected = instanceClassFilter === cls.id
      const hasChildren = cls.children && cls.children.length > 0
      const isCollapsed = collapsedClasses.has(cls.id)
      const result = [
        <button key={cls.id} onClick={() => setInstanceClassFilter(cls.id)}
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
      if (hasChildren && !isCollapsed) {
        result.push(...renderClassTree(cls.children, depth + 1))
      }
      return result
    })
  }

  // 当前选中类的属性绑定列表
  const classBindings = useMemo(() => {
    if (!classId) return []
    const bindings: { propId: string; propName: string; dataType: DataType; required: boolean; bindingIdx: number }[] = []
    properties.forEach((prop) => {
      prop.bindings.forEach((b, i) => {
        if (b.classId === classId) {
          bindings.push({ propId: prop.id, propName: prop.name, dataType: prop.dataType, required: b.required, bindingIdx: i })
        }
      })
    })
    return bindings
  }, [classId, properties])

  // 可用的关系（主体类匹配当前选中类）
  const availableRelations = useMemo(() => {
    if (!classId) return []
    return relations.filter((r) => r.endpoints.some((ep) => ep.sourceClassId === classId))
  }, [classId, relations])

  const getRelationTargetClass = (relationId: string) => {
    const rel = relations.find((r) => r.id === relationId)
    if (!rel) return ''
    const ep = rel.endpoints.find((e) => e.sourceClassId === classId)
    return ep?.targetClassId || rel.endpoints[0]?.targetClassId || ''
  }

  const addRelation = () => setTempRelations([...tempRelations, { key: `rel-${Date.now()}`, relationId: '', targetInstanceId: '' }])
  const updateTempRelation = (key: string, u: Partial<TempRelation>) => setTempRelations(tempRelations.map((r) => (r.key === key ? { ...r, ...u } : r)))
  const removeTempRelation = (key: string) => setTempRelations(tempRelations.filter((r) => r.key !== key))

  const resetForm = () => {
    setName(DEFAULT_FORM.name)
    setDescription(DEFAULT_FORM.description)
    setClassId(DEFAULT_FORM.classId)
    setPropValues({})
    setTempRelations([])
    setEditingId(null)
  }

  const openCreate = () => {
    resetForm()
    setClassId(instanceClassFilter !== 'all' ? instanceClassFilter : '')
    setDialogOpen(true)
  }

  const openEdit = (inst: Instance) => {
    setEditingId(inst.id)
    setName(inst.name)
    setDescription(inst.description)
    setClassId(inst.classId)
    setPropValues(inst.properties || {})
    setTempRelations((inst.relations || []).map((r) => ({ key: r.relationId + r.targetInstanceId, relationId: r.relationId, targetInstanceId: r.targetInstanceId })))
    setDialogOpen(true)
  }

  const handleSubmit = () => {
    if (!name.trim() || !classId || !id) return
    const data = {
      ontologyId: id,
      classId,
      name: name.trim(),
      description: description.trim(),
      properties: { ...propValues },
      relations: tempRelations.filter((r) => r.relationId && r.targetInstanceId).map((r) => ({ relationId: r.relationId, targetInstanceId: r.targetInstanceId })),
    }
    if (isEdit) {
      updateInstance(editingId!, data)
    } else {
      addInstance(data)
    }
    resetForm()
    setDialogOpen(false)
  }

  const handleDelete = () => {
    if (deleteId) {
      deleteInstance(deleteId)
      setDeleteId(null)
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) resetForm()
    setDialogOpen(open)
  }

  // 根据数据类型渲染输入控件
  const renderPropertyInput = (binding: { propId: string; propName: string; dataType: DataType; required: boolean }) => {
    const value = propValues[binding.propId]
    const onChange = (v: unknown) => setPropValues((prev) => ({ ...prev, [binding.propId]: v }))

    switch (binding.dataType) {
      case 'boolean':
        return (
          <div className="flex items-center gap-2">
            <Switch checked={value === true} onCheckedChange={(v) => onChange(v)} />
            <span className="text-xs text-text-muted">{value === true ? '是' : '否'}</span>
          </div>
        )
      case 'integer':
        return (
          <Input
            type="number"
            step="1"
            value={value != null ? String(value) : ''}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
            placeholder={`请输入${binding.propName}`}
          />
        )
      case 'decimal':
        return (
          <Input
            type="number"
            step="0.01"
            value={value != null ? String(value) : ''}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
            placeholder={`请输入${binding.propName}`}
          />
        )
      case 'date':
        return (
          <Input
            type="date"
            value={value != null ? String(value) : ''}
            onChange={(e) => onChange(e.target.value || undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
          />
        )
      case 'datetime':
        return (
          <Input
            type="datetime-local"
            value={value != null ? String(value) : ''}
            onChange={(e) => onChange(e.target.value || undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
          />
        )
      case 'text':
      default:
        return (
          <Input
            value={value != null ? String(value) : ''}
            onChange={(e) => onChange(e.target.value || undefined)}
            className="border-border bg-bg-tertiary text-text-primary text-sm h-9"
            placeholder={`请输入${binding.propName}`}
          />
        )
    }
  }

  // 每个类的实例数量
  const classInstanceCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    instances.forEach((inst) => {
      counts[inst.classId] = (counts[inst.classId] || 0) + 1
    })
    return counts
  }, [instances])

  const selectedClassName = instanceClassFilter === 'all' ? '全部实例' : getClassName(instanceClassFilter)

  return (
    <div className="flex h-full flex-col">
      {/* ========== 下方：左侧类树 + 右侧内容 ========== */}
      <div className="flex flex-1 min-h-0">
        {/* 左侧：类列表 */}
        <div className="w-64 shrink-0 border-r border-border bg-bg-secondary flex flex-col">
          <div className="px-3 py-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-text-muted" />
              <Input placeholder="筛选类..." value={classSearch} onChange={(e) => setClassSearch(e.target.value)} className="h-7 border-border bg-bg-tertiary pl-7 text-xs" />
            </div>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-0.5">
              <button
                onClick={() => setInstanceClassFilter('all')}
                className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${instanceClassFilter === 'all' ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
              >
                <div className={`flex h-6 w-6 items-center justify-center rounded text-xs ${instanceClassFilter === 'all' ? 'bg-accent-purple/20' : 'bg-bg-tertiary'}`}><Box className="h-3.5 w-3.5" /></div>
                <span className="flex-1 text-left">全部</span>
                <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted">{instances.length}</Badge>
              </button>
              {(filteredClasses.length === 0 ? (
                <p className="text-xs text-text-muted text-center py-4">未找到匹配的类</p>
              ) : (
                renderClassTree(classTree)
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* 右侧：实例表格 */}
        <div className="flex-1 flex flex-col min-w-0">
          {instanceViewMode === 'graph' ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-purple/10">
                  <Share2 className="h-8 w-8 text-accent-purple" />
                </div>
                <h2 className="mb-2 text-lg font-semibold text-text-primary">拓扑视图</h2>
                <p className="text-sm text-text-muted">实例拓扑图将在后续版本中实现。</p>
              </div>
            </div>
          ) : (
          <div className="flex-1 overflow-auto">
            <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-xs text-text-muted">名称</TableHead>
                <TableHead className="text-xs text-text-muted">描述</TableHead>
                <TableHead className="text-xs text-text-muted">所属类</TableHead>
                <TableHead className="text-xs text-text-muted">属性值 / 关系</TableHead>
                <TableHead className="text-right text-xs text-text-muted w-[80px]">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInstances.map((inst) => {
                const propEntries = Object.entries(inst.properties).slice(0, 2)
                const relCount = inst.relations.length
                const cls = classes.find((c) => c.id === inst.classId)
                const IconComp = cls?.icon ? (getIconComponentByName(cls.icon) || Box) : Box
                return (
                <TableRow key={inst.id} className="border-border hover:bg-bg-hover cursor-pointer" onClick={() => setViewId(inst.id)}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-purple/15 text-xs text-accent-purple">
                        <IconComp className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-sm font-medium text-text-primary">{inst.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-text-secondary max-w-[260px] truncate">
                    {inst.description || '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="border-border bg-bg-tertiary text-xs text-text-secondary">
                      {getClassName(inst.classId)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      {propEntries.map(([propId, val]) => {
                        const prop = properties.find((p) => p.id === propId)
                        return (
                          <span key={propId} className="text-xs text-text-secondary">
                            <span className="text-text-muted">{prop?.name || propId}:</span> {String(val)}
                          </span>
                        )
                      })}
                      {propEntries.length === 0 && <span className="text-xs text-text-muted">—</span>}
                      {relCount > 0 && (
                        <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-muted self-start">
                          {relCount} 个关系
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-text-muted hover:text-text-primary"
                        onClick={(e) => { e.stopPropagation(); openEdit(inst) }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-text-muted hover:text-accent-red"
                        onClick={(e) => { e.stopPropagation(); setDeleteId(inst.id) }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                )
              })}
              {filteredInstances.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-20 text-center text-text-muted">
                    {instanceSearchQuery || instanceStatusFilter !== 'all' ? '未找到匹配的实例' : '暂无实例'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        )}
      </div>
      </div>

      {/* ========== 创建/编辑对话框 ========== */}
      <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent
          className="border-border bg-bg-secondary sm:max-w-[560px]"
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="text-text-primary">
              {isEdit ? '编辑实例' : '新建实例'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1 pl-1">
            {/* 名称 */}
            <div className="space-y-1.5">
              <Label className="text-text-secondary text-xs">
                名称 <span className="text-accent-red">*</span>
              </Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：张三"
                className="border-border bg-bg-tertiary text-text-primary text-sm"
              />
            </div>

            {/* 描述 */}
            <div className="space-y-1.5">
              <Label className="text-text-secondary text-xs">描述</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="描述这个实例"
                className="min-h-[60px] border-border bg-bg-tertiary text-text-primary text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-text-secondary text-xs">
                  所属类 <span className="text-accent-red">*</span>
                </Label>
                <Select value={classId} onValueChange={(v) => { setClassId(v); setPropValues({}) }}>
                  <SelectTrigger className="border-border bg-bg-tertiary text-text-primary text-sm h-9">
                    <SelectValue placeholder="选择类" />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-bg-tertiary">
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.label || c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Select value={status} onValueChange={(v) => setStatus(v as 'active' | 'archived')}>
                  <SelectTrigger className="border-border bg-bg-tertiary text-text-primary text-sm h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-bg-tertiary">
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* 动态属性表单 */}
            {classBindings.length > 0 && (
              <div className="space-y-3">
                <Label className="text-text-secondary text-xs font-medium">属性值</Label>
                <div className="space-y-3 rounded-lg border border-border bg-bg-tertiary p-3">
                  {classBindings.map((binding) => (
                    <div key={binding.propId} className="space-y-1.5">
                      <Label className="text-text-secondary text-xs">
                        {binding.propName}
                        {binding.required && <span className="text-accent-red ml-1">*</span>}
                        <span className="text-text-muted ml-1.5 text-[10px]">
                          ({DATA_TYPE_LABELS[binding.dataType]})
                        </span>
                      </Label>
                      {renderPropertyInput(binding)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 关系 */}
            {classId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-text-secondary text-xs font-medium">关联关系</Label>
                  <Button variant="ghost" size="sm" className="h-6 gap-1 text-[10px] text-text-muted hover:text-text-secondary" onClick={addRelation}><Plus className="h-3 w-3" />添加</Button>
                </div>
                {tempRelations.map((tr) => {
                  const targetClassId = getRelationTargetClass(tr.relationId)
                  const targetInstances = instances.filter((i) => !targetClassId || i.classId === targetClassId)
                  return (
                    <div key={tr.key} className="flex items-center gap-2">
                      <Select value={tr.relationId} onValueChange={(v) => updateTempRelation(tr.key, { relationId: v, targetInstanceId: '' })}>
                        <SelectTrigger className="h-8 border-border bg-bg-tertiary text-text-primary text-xs flex-1"><SelectValue placeholder="选择关系" /></SelectTrigger>
                        <SelectContent className="border-border bg-bg-tertiary">{availableRelations.map((r) => (<SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>))}</SelectContent>
                      </Select>
                      <span className="text-text-muted text-xs">→</span>
                      <Select value={tr.targetInstanceId} onValueChange={(v) => updateTempRelation(tr.key, { targetInstanceId: v })}>
                        <SelectTrigger className="h-8 border-border bg-bg-tertiary text-text-primary text-xs flex-1"><SelectValue placeholder="目标实例" /></SelectTrigger>
                        <SelectContent className="border-border bg-bg-tertiary">{targetInstances.map((i) => (<SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>))}</SelectContent>
                      </Select>
                      <button onClick={() => removeTempRelation(tr.key)} className="rounded p-0.5 text-text-muted hover:text-accent-red shrink-0"><Trash2 className="h-3 w-3" /></button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              取消
            </Button>
            <Button
              className="bg-accent-purple hover:bg-accent-purple/90"
              onClick={handleSubmit}
              disabled={!name.trim() || !classId}
            >
              {isEdit ? '保存' : '创建'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========== 删除确认对话框 ========== */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="border-border bg-bg-secondary">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-text-primary">确认删除</AlertDialogTitle>
            <AlertDialogDescription className="text-text-muted">
              确定要删除实例「{instances.find((i) => i.id === deleteId)?.name}」吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-border bg-bg-tertiary text-text-secondary hover:bg-bg-hover">
              取消
            </AlertDialogCancel>
            <AlertDialogAction className="bg-accent-red hover:bg-accent-red/90" onClick={handleDelete}>
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========== 详情 Sheet ========== */}
      <Sheet open={!!viewId} onOpenChange={() => setViewId(null)}>
        <SheetContent className="flex flex-col border-l border-border bg-bg-secondary p-0 sm:max-w-[420px] top-14 h-[calc(100%-3.5rem)] [&>button]:hidden">
          <SheetHeader className="shrink-0 border-b border-border px-5 py-4">
            <SheetTitle className="text-base text-text-primary">{viewInst?.name}</SheetTitle>
            {viewInst?.description && <p className="mt-1 text-xs text-text-muted">{viewInst.description}</p>}
            <div className="mt-2 flex items-center gap-2">
              <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{viewInst ? getClassName(viewInst.classId) : ''}</Badge>
            </div>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {viewInst && Object.keys(viewInst.properties).length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">属性值</span>
                <div className="space-y-1.5">
                  {Object.entries(viewInst.properties).map(([propId, val]) => {
                    const prop = properties.find((p) => p.id === propId)
                    return (
                      <div key={propId} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs">
                        <span className="text-text-muted">{prop?.name || propId}</span>
                        <span className="text-text-primary ml-2 font-medium">{String(val)}</span>
                        {prop && <Badge variant="outline" className="ml-2 border-border bg-bg-secondary text-[10px] text-text-muted">{DATA_TYPE_LABELS[prop.dataType as DataType]}</Badge>}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            {viewInst && viewInst.relations.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">关联关系</span>
                <div className="space-y-1.5">
                  {viewInst.relations.map((r, i) => {
                    const rel = relations.find((rel) => rel.id === r.relationId)
                    const target = instances.find((inst) => inst.id === r.targetInstanceId)
                    return (
                      <div key={i} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs">
                        <span className="text-accent-purple font-medium">{rel?.name || r.relationId}</span>
                        <span className="text-text-muted mx-1">→</span>
                        <span className="text-text-primary">{target?.name || r.targetInstanceId}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}