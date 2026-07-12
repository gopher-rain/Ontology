import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import type { ActionType, ActionParam, DataType } from '@/types'
import { DATA_TYPE_LABELS } from '@/types'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Zap, Plus, Trash2, Pencil, Settings, Code } from 'lucide-react'

interface TempParam {
  key: string
  name: string
  type: string
  required: boolean
  description: string
  defaultValue: string
}

const DEFAULT_FORM = { name: '', description: '' }

function generateKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function ActionTypeDialog({ open, onOpenChange, actionTypeId }: { open: boolean; onOpenChange: (open: boolean) => void; actionTypeId: string | null }) {
  const { id: ontologyId } = useParams<{ id: string }>()
  const classes = useOntologyStore((s) => s.classes)
  const actionTypes = useOntologyStore((s) => s.actionTypes)
  const addActionType = useOntologyStore((s) => s.addActionType)
  const updateActionType = useOntologyStore((s) => s.updateActionType)

  const isEdit = !!actionTypeId
  const editingActionType = actionTypeId ? actionTypes.find((a) => a.id === actionTypeId) : undefined

  const [name, setName] = useState(DEFAULT_FORM.name)
  const [description, setDescription] = useState(DEFAULT_FORM.description)
  const [classId, setClassId] = useState('')
  const [scriptBody, setScriptBody] = useState('')
  const [params, setParams] = useState<TempParam[]>([])

  useEffect(() => {
    if (editingActionType) {
      setName(editingActionType.name)
      setDescription(editingActionType.description)
      setClassId(editingActionType.classId)
      setScriptBody(editingActionType.scriptBody || '')
      setParams((editingActionType.params || []).map((p) => ({
        key: generateKey('param'),
        name: p.name,
        type: p.type,
        required: p.required,
        description: p.description || '',
        defaultValue: p.defaultValue != null ? String(p.defaultValue) : '',
      })))
    }
  }, [editingActionType])

  const addParam = () => setParams([...params, { key: generateKey('param'), name: '', type: 'text', required: false, description: '', defaultValue: '' }])
  const updateParam = (key: string, u: Partial<TempParam>) => setParams(params.map((p) => (p.key === key ? { ...p, ...u } : p)))
  const removeParam = (key: string) => setParams(params.filter((p) => p.key !== key))

  const handleSubmit = () => {
    if (!name.trim() || !ontologyId) return
    const builtParams: ActionParam[] = params.filter((p) => p.name).map((p) => ({
      name: p.name, type: p.type as DataType, required: p.required,
      description: p.description || undefined, defaultValue: p.defaultValue || undefined,
    }))
    const data = { ontologyId, name: name.trim(), description: description.trim(), classId, scriptBody: scriptBody.trim() || undefined, params: builtParams }
    if (isEdit && actionTypeId) updateActionType(actionTypeId, data)
    else addActionType(data)
    resetForm(); onOpenChange(false)
  }

  const resetForm = () => {
    setClassId(''); setScriptBody(''); setParams([])
  }

  return (
    <Dialog open={open} onOpenChange={(open) => { if (!open) resetForm(); onOpenChange(open) }}>
      <DialogContent className="border-border bg-bg-secondary sm:max-w-[680px]" onInteractOutside={(e) => e.preventDefault()} onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader><DialogTitle className="text-text-primary">{isEdit ? '编辑动作类型' : '新建动作类型'}</DialogTitle></DialogHeader>
        <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1 pl-1">
          <div className="space-y-1.5"><Label className="text-text-secondary text-xs">动作名称 <span className="text-accent-red">*</span></Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：analyze" className="border-border bg-bg-tertiary text-text-primary text-sm" /></div>
          <div className="space-y-1.5"><Label className="text-text-secondary text-xs">描述</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="描述这个动作类型的用途" className="border-border bg-bg-tertiary text-text-primary text-sm min-h-[60px]" /></div>
          <div className="space-y-1.5"><Label className="text-text-secondary text-xs">适用主体</Label><Select value={classId} onValueChange={setClassId}><SelectTrigger className="border-border bg-bg-tertiary text-text-primary text-sm min-w-[200px]"><SelectValue placeholder="选择适用的类" /></SelectTrigger><SelectContent className="border-border bg-bg-tertiary">{classes.map((cls) => (<SelectItem key={cls.id} value={cls.id}>{cls.label || cls.name}</SelectItem>))}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label className="text-text-secondary text-xs">脚本体 (Script Body)</Label><Textarea value={scriptBody} onChange={(e) => setScriptBody(e.target.value)} placeholder="输入动作执行的脚本代码..." className="font-mono border-border bg-bg-tertiary text-text-primary text-sm min-h-[80px]" /></div>
          <Separator className="bg-border" />

          {/* 参数列表 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between"><Label className="text-text-secondary text-xs font-medium">参数定义</Label><span className="text-[10px] text-text-muted">{params.length} 个参数</span></div>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-bg-tertiary"><th className="px-3 py-2 text-left font-medium text-text-muted">参数名</th><th className="px-3 py-2 text-left font-medium text-text-muted">类型</th><th className="px-3 py-2 text-center font-medium text-text-muted w-14">必填</th><th className="px-3 py-2 text-left font-medium text-text-muted">默认值</th><th className="px-3 py-2 text-left font-medium text-text-muted">描述</th><th className="px-3 py-2 text-center font-medium text-text-muted w-10"></th></tr></thead>
                <tbody>
                  {params.map((p) => (
                    <tr key={p.key} className="border-b border-border last:border-0">
                      <td className="px-3 py-1.5"><Input value={p.name} onChange={(e) => updateParam(p.key, { name: e.target.value })} className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0" placeholder="参数名" /></td>
                      <td className="px-3 py-1.5"><Select value={p.type} onValueChange={(v) => updateParam(p.key, { type: v })}><SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[80px] focus:ring-0"><SelectValue /></SelectTrigger><SelectContent className="border-border bg-bg-tertiary">{['text','integer','decimal','boolean','date','datetime'].map((t) => (<SelectItem key={t} value={t}>{DATA_TYPE_LABELS[t as DataType]}</SelectItem>))}</SelectContent></Select></td>
                      <td className="px-3 py-1.5 text-center"><Switch checked={p.required} onCheckedChange={(v) => updateParam(p.key, { required: v })} className="scale-75" /></td>
                      <td className="px-3 py-1.5"><Input value={p.defaultValue} onChange={(e) => updateParam(p.key, { defaultValue: e.target.value })} className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0" placeholder="—" /></td>
                      <td className="px-3 py-1.5"><Input value={p.description} onChange={(e) => updateParam(p.key, { description: e.target.value })} className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0" placeholder="描述" /></td>
                      <td className="px-3 py-1.5 text-center"><button onClick={() => removeParam(p.key)} className="rounded p-0.5 text-text-muted hover:text-accent-red"><Trash2 className="h-3 w-3" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {params.length === 0 && (<div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-4 text-center"><Settings className="mb-1.5 h-6 w-6 text-text-muted" /><p className="text-xs text-text-muted">暂无参数定义</p></div>)}
            <Button variant="outline" className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover" onClick={addParam}><Plus className="h-3.5 w-3.5" />添加参数</Button>
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button><Button className="bg-accent-orange hover:bg-accent-orange/90" onClick={handleSubmit} disabled={!name.trim()}>{isEdit ? '保存' : '创建'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function ActionTypesPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)
  const classes = useOntologyStore((s) => s.classes)
  const actionTypes = useOntologyStore((s) => s.actionTypes)
  const actionTypeCreateDialogOpen = useOntologyStore((s) => s.actionTypeCreateDialogOpen)
  const setActionTypeCreateDialogOpen = useOntologyStore((s) => s.setActionTypeCreateDialogOpen)
  const deleteActionType = useOntologyStore((s) => s.deleteActionType)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)

  useEffect(() => { if (id) selectOntologyFromApi(id) }, [id, selectOntologyFromApi])
  useEffect(() => { if (actionTypeCreateDialogOpen) { handleCreate(); setActionTypeCreateDialogOpen(false) } }, [actionTypeCreateDialogOpen])

  const getClassName = (classId: string) => { const cls = classes.find((c) => c.id === classId); return cls?.label || cls?.name || classId }
  const viewItem = viewId ? actionTypes.find((a) => a.id === viewId) : null
  const deleteTarget = deleteId ? actionTypes.find((a) => a.id === deleteId) : null

  const handleCreate = () => { setEditingId(null); setDialogOpen(true) }
  const handleEdit = (atId: string) => { setEditingId(atId); setDialogOpen(true) }
  const handleDelete = () => { if (deleteId) { deleteActionType(deleteId); setDeleteId(null) } }

  return (
    <div className="flex h-full flex-col">
      <style>{`@keyframes fadeInUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }`}</style>
      <div className="flex-1 overflow-auto p-6">
        {actionTypes.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-text-muted">
            <Zap className="h-12 w-12 opacity-20" /><p className="text-sm">暂无动作类型</p>
            <Button className="gap-1.5 bg-accent-orange hover:bg-accent-orange/90" onClick={handleCreate}><Plus className="h-4 w-4" />新建动作</Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {actionTypes.map((at, index) => {
              const paramCount = (at.params || []).length
              return (
                <div key={at.id} className="flex flex-col rounded-lg border bg-bg-secondary p-4 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300 cursor-pointer" onClick={() => setViewId(at.id)} style={{ animation: 'fadeInUp 0.4s ease forwards', animationDelay: `${0.1 + index * 0.05}s`, opacity: 0, borderColor: viewId === at.id ? 'var(--color-accent-orange)' : 'transparent' }} onMouseEnter={(e) => { if (viewId !== at.id) (e.currentTarget as HTMLElement).style.borderColor = 'var(--color-accent-orange)' }} onMouseLeave={(e) => { if (viewId !== at.id) (e.currentTarget as HTMLElement).style.borderColor = 'transparent' }}>
                  <div className="flex-1">
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-orange/15"><Zap className="h-4 w-4 text-accent-orange" /></div>
                      <div>
                        <h3 className="text-sm font-semibold text-text-primary">{at.name}</h3>
                      </div>
                    </div>
                    {at.description && <p className="text-xs text-text-muted line-clamp-2 mb-2">{at.description}</p>}
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{getClassName(at.classId)}</Badge>
                      <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary"><Settings className="h-3 w-3 mr-0.5" />{paramCount} 参数</Badge>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-3 mt-3">
                    <span className="text-[10px] text-text-muted">{paramCount} 参数</span>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-text-primary" onClick={(e) => { e.stopPropagation(); handleEdit(at.id) }}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-accent-red" onClick={(e) => { e.stopPropagation(); setDeleteId(at.id) }}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <ActionTypeDialog open={dialogOpen} onOpenChange={setDialogOpen} actionTypeId={editingId} />

      <Sheet open={!!viewId} onOpenChange={() => setViewId(null)}>
        <SheetContent className="flex flex-col border-l border-border bg-bg-secondary p-0 sm:max-w-[420px] top-14 h-[calc(100%-3.5rem)] [&>button]:hidden">
          <SheetHeader className="shrink-0 border-b border-border px-5 py-4">
            <SheetTitle className="text-base text-text-primary">{viewItem?.name}</SheetTitle>
            {viewItem?.description && <p className="mt-1 text-xs text-text-muted">{viewItem.description}</p>}
            <div className="mt-2 flex items-center gap-2">
              <Badge variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{viewItem ? getClassName(viewItem.classId) : ''}</Badge>
            </div>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {viewItem?.scriptBody && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5"><Code className="h-3.5 w-3.5 text-accent-orange" /><span className="text-[10px] font-semibold uppercase tracking-wider text-accent-orange">脚本体</span></div>
                <div className="rounded-lg border border-border bg-bg-tertiary p-3"><pre className="text-xs text-text-secondary font-mono whitespace-pre-wrap">{viewItem.scriptBody}</pre></div>
              </div>
            )}
            {viewItem && (viewItem.params || []).length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5"><Settings className="h-3.5 w-3.5 text-accent-orange" /><span className="text-[10px] font-semibold uppercase tracking-wider text-accent-orange">参数 ({viewItem.params.length})</span></div>
                <div className="space-y-1.5">{viewItem.params.map((p, i) => (<div key={i} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs"><div className="flex items-center gap-1.5"><span className="text-text-primary font-medium">{p.name}</span><Badge variant="outline" className="border-border bg-bg-secondary text-[10px] text-text-muted">{DATA_TYPE_LABELS[p.type as DataType]}</Badge>{p.required && <span className="text-[10px] text-accent-red">*必填</span>}{p.defaultValue != null && <span className="text-[10px] text-text-muted">={String(p.defaultValue)}</span>}</div>{p.description && <p className="mt-1 text-[10px] text-text-muted">{p.description}</p>}</div>))}</div>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="border-border bg-bg-secondary"><AlertDialogHeader><AlertDialogTitle className="text-text-primary">确认删除</AlertDialogTitle><AlertDialogDescription className="text-text-muted">确定要删除动作「{deleteTarget?.name}」吗？</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-border bg-bg-tertiary text-text-secondary hover:bg-bg-hover">取消</AlertDialogCancel><AlertDialogAction className="bg-accent-red hover:bg-accent-red/90" onClick={handleDelete}>删除</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  )
}