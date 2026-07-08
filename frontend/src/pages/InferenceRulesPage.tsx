import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import type { InferenceRule, InferenceCondition, InferenceConclusion, RuleOperator, RuleVariable, RelationCondition, DataType } from '@/types'
import { RULE_OPERATOR_LABELS } from '@/types'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Separator } from '@/components/ui/separator'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Brain, Plus, Trash2, Pencil, GanttChart, ArrowRight, GitBranch } from 'lucide-react'

interface TempCondition {
  key: string
  classId: string
  propertyId: string
  operator: RuleOperator
  value: string
  value2: string
}

interface TempRelationCondition {
  key: string
  sourceClassId: string
  targetClassId: string
  relationId: string
}

interface TempConclusion {
  key: string
  classId: string
  type: 'classify' | 'setProperty'
  targetClassId: string
  propertyId: string
  value: string
}


const DEFAULT_FORM = { name: '', description: '' }

function generateKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function RuleDialog({ open, onOpenChange, ruleId }: { open: boolean; onOpenChange: (open: boolean) => void; ruleId: string | null }) {
  const { id: ontologyId } = useParams<{ id: string }>()
  const classes = useOntologyStore((s) => s.classes)
  const properties = useOntologyStore((s) => s.properties)
  const relations = useOntologyStore((s) => s.relations)
  const inferenceRules = useOntologyStore((s) => s.inferenceRules)
  const addInferenceRule = useOntologyStore((s) => s.addInferenceRule)
  const updateInferenceRule = useOntologyStore((s) => s.updateInferenceRule)

  const isEdit = !!ruleId
  const editingRule = ruleId ? inferenceRules.find((r) => r.id === ruleId) : undefined

  const [name, setName] = useState(DEFAULT_FORM.name)
  const [description, setDescription] = useState(DEFAULT_FORM.description)
  const [conditions, setConditions] = useState<TempCondition[]>([])
  const [relationConditions, setRelationConditions] = useState<TempRelationCondition[]>([])
  const [conclusions, setConclusions] = useState<TempConclusion[]>([])

  useEffect(() => {
    if (editingRule) {
      setName(editingRule.name)
      setDescription(editingRule.description)
      const vars = editingRule.variables || []
      const getClassId = (vid: string) => vars.find((v) => v.id === vid)?.classId || ''
      setConditions((editingRule.conditions || []).map((c) => ({
        key: c.id, classId: getClassId(c.variableId), propertyId: c.propertyId,
        operator: c.operator, value: c.value, value2: c.value2 || '',
      })))
      setRelationConditions((editingRule.relationConditions || []).map((rc) => ({
        key: rc.id, sourceClassId: getClassId(rc.sourceVariableId), targetClassId: getClassId(rc.targetVariableId),
        relationId: rc.relationId,
      })))
      setConclusions((editingRule.conclusions || []).map((c) => ({
        key: c.id, classId: getClassId(c.variableId), type: c.type,
        targetClassId: c.targetClassId || '', propertyId: c.propertyId || '', value: c.value,
      })))
    }
  }, [editingRule])

  const getClassProperties = (classId: string) => {
    if (!classId) return properties
    return properties.filter((p) => p.bindings.some((b: any) => b.classId === classId))
  }

  const getOperatorsForProperty = (propertyId: string): RuleOperator[] => {
    if (!propertyId) return Object.keys(RULE_OPERATOR_LABELS) as RuleOperator[]
    const prop = properties.find((p) => p.id === propertyId)
    if (!prop) return Object.keys(RULE_OPERATOR_LABELS) as RuleOperator[]
    const dt: DataType = prop.dataType
    if (dt === 'text') return ['eq', 'neq', 'contains', 'notContains']
    if (dt === 'integer' || dt === 'decimal') return ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between']
    if (dt === 'boolean') return ['eq', 'neq']
    if (dt === 'date' || dt === 'datetime') return ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between']
    return ['eq', 'neq']
  }

  // 内部构建变量（提交时自动生成）
  const buildVariables = (): RuleVariable[] => {
    const classIds = new Set<string>()
    conditions.forEach((c) => { if (c.classId) classIds.add(c.classId) })
    relationConditions.forEach((rc) => { if (rc.sourceClassId) classIds.add(rc.sourceClassId); if (rc.targetClassId) classIds.add(rc.targetClassId) })
    conclusions.forEach((c) => { if (c.classId) classIds.add(c.classId) })
    return Array.from(classIds).map((cid) => {
      const cls = classes.find((c) => c.id === cid)
      return { id: `v-${cid}`, name: (cls?.label || cls?.name || cid).toLowerCase().replace(/\s+/g, '_'), classId: cid }
    })
  }

  const getVarId = (classId: string) => `v-${classId}`

  const addCondition = () => setConditions([...conditions, { key: generateKey('cond'), classId: '', propertyId: '', operator: 'eq' as RuleOperator, value: '', value2: '' }])
  const updateCondition = (key: string, u: Partial<TempCondition>) => setConditions(conditions.map((c) => (c.key === key ? { ...c, ...u } : c)))
  const removeCondition = (key: string) => setConditions(conditions.filter((c) => c.key !== key))

  const addRelationCondition = () => setRelationConditions([...relationConditions, { key: generateKey('relcond'), sourceClassId: '', targetClassId: '', relationId: '' }])
  const updateRelationCondition = (key: string, u: Partial<TempRelationCondition>) => setRelationConditions(relationConditions.map((rc) => (rc.key === key ? { ...rc, ...u } : rc)))
  const removeRelationCondition = (key: string) => setRelationConditions(relationConditions.filter((rc) => rc.key !== key))

  const addConclusion = () => setConclusions([...conclusions, { key: generateKey('conc'), classId: '', type: 'classify', targetClassId: '', propertyId: '', value: '' }])
  const updateConclusion = (key: string, u: Partial<TempConclusion>) => setConclusions(conclusions.map((c) => (c.key === key ? { ...c, ...u } : c)))
  const removeConclusion = (key: string) => setConclusions(conclusions.filter((c) => c.key !== key))

  const handleSubmit = () => {
    if (!name.trim() || !ontologyId) return
    const vars = buildVariables()
    const builtConditions: InferenceCondition[] = conditions.filter((c) => c.classId && c.propertyId && c.value).map((c) => ({
      id: c.key, variableId: getVarId(c.classId), propertyId: c.propertyId, operator: c.operator,
      value: c.value, value2: c.operator === 'between' && c.value2 ? c.value2 : undefined,
    }))
    const builtRelConds: RelationCondition[] = relationConditions.filter((rc) => rc.sourceClassId && rc.targetClassId && rc.relationId).map((rc) => ({
      id: rc.key, sourceVariableId: getVarId(rc.sourceClassId), targetVariableId: getVarId(rc.targetClassId), relationId: rc.relationId,
    }))
    const builtConclusions: InferenceConclusion[] = conclusions.filter((c) => c.classId && c.value).map((c) => ({
      id: c.key, variableId: getVarId(c.classId), type: c.type,
      targetClassId: c.type === 'classify' && c.targetClassId ? c.targetClassId : undefined,
      propertyId: c.type === 'setProperty' && c.propertyId ? c.propertyId : undefined, value: c.value,
    }))
    const primaryClassId = vars.length > 0 ? vars[0].classId : ''
    const data = { name: name.trim(), description: description.trim(),  classId: primaryClassId, variables: vars, conditions: builtConditions, relationConditions: builtRelConds, conclusions: builtConclusions }
    if (isEdit && ruleId) updateInferenceRule(ruleId, data)
    else addInferenceRule({ ontologyId, ...data })
    resetForm(); onOpenChange(false)
  }

  const resetForm = () => {
    setConditions([]); setRelationConditions([]); setConclusions([])
  }

  return (
    <Dialog open={open} onOpenChange={(open) => { if (!open) resetForm(); onOpenChange(open) }}>
      <DialogContent className="border-border bg-bg-secondary sm:max-w-[680px]" onInteractOutside={(e) => e.preventDefault()} onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader><DialogTitle className="text-text-primary">{isEdit ? '编辑推理规则' : '新建推理规则'}</DialogTitle></DialogHeader>
        <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1 pl-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label className="text-text-secondary text-xs">规则名称 <span className="text-accent-red">*</span></Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：高价值客户分类" className="border-border bg-bg-tertiary text-text-primary text-sm" /></div>
          </div>
          <div className="space-y-1.5"><Label className="text-text-secondary text-xs">描述</Label><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="描述这条规则的用途和触发条件" className="border-border bg-bg-tertiary text-text-primary text-sm" /></div>
          <Separator className="bg-border" />

          {/* IF 属性条件 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between"><Label className="text-text-secondary text-xs font-medium">IF 属性条件</Label><span className="text-[10px] text-text-muted">{conditions.length} 条</span></div>
            {conditions.map((c) => {
              const condProps = getClassProperties(c.classId)
              return (
                <div key={c.key} className="flex items-center gap-2 rounded-lg border border-border bg-bg-tertiary p-2">
                  <Select value={c.classId} onValueChange={(v) => updateCondition(c.key, { classId: v, propertyId: '' })}>
                    <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[120px] focus:ring-0"><SelectValue placeholder="选择类" /></SelectTrigger>
                    <SelectContent className="border-border bg-bg-tertiary">{classes.map((cls) => (<SelectItem key={cls.id} value={cls.id}>{cls.label || cls.name}</SelectItem>))}</SelectContent>
                  </Select>
                  <span className="text-text-muted text-[10px]">.</span>
                  <Select value={c.propertyId} onValueChange={(v) => {
                      const validOps = getOperatorsForProperty(v)
                      updateCondition(c.key, { propertyId: v, operator: validOps.includes(c.operator) ? c.operator : 'eq' })
                    }} disabled={!c.classId}>
                    <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[100px] focus:ring-0"><SelectValue placeholder="属性" /></SelectTrigger>
                    <SelectContent className="border-border bg-bg-tertiary">{condProps.map((p) => (<SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>))}</SelectContent>
                  </Select>
                  <Select value={c.operator} onValueChange={(v) => updateCondition(c.key, { operator: v as RuleOperator })}>
                    <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[80px] focus:ring-0"><SelectValue /></SelectTrigger>
                    <SelectContent className="border-border bg-bg-tertiary">{getOperatorsForProperty(c.propertyId).map((op) => (<SelectItem key={op} value={op}>{RULE_OPERATOR_LABELS[op]}</SelectItem>))}</SelectContent>
                  </Select>
                  <Input value={c.value} onChange={(e) => updateCondition(c.key, { value: e.target.value })} className="h-7 flex-1 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0" placeholder="值" />
                  {c.operator === 'between' && <Input value={c.value2} onChange={(e) => updateCondition(c.key, { value2: e.target.value })} className="h-7 w-20 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0" placeholder="值2" />}
                  <button onClick={() => removeCondition(c.key)} className="rounded p-0.5 text-text-muted hover:text-accent-red shrink-0"><Trash2 className="h-3 w-3" /></button>
                </div>
              )
            })}
            {conditions.length === 0 && (<div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-4 text-center"><GanttChart className="mb-1.5 h-6 w-6 text-text-muted" /><p className="text-xs text-text-muted">暂无 IF 属性条件</p></div>)}
            <Button variant="outline" className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover" onClick={addCondition}><Plus className="h-3.5 w-3.5" />添加属性条件</Button>
          </div>
          <Separator className="bg-border" />

          {/* IF 关系条件 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between"><Label className="text-text-secondary text-xs font-medium">IF 关系条件</Label><span className="text-[10px] text-text-muted">{relationConditions.length} 条</span></div>
            {relationConditions.map((rc) => (
              <div key={rc.key} className="flex items-center gap-2 rounded-lg border border-border bg-bg-tertiary p-2">
                <Select value={rc.sourceClassId} onValueChange={(v) => updateRelationCondition(rc.key, { sourceClassId: v })}>
                  <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[120px] focus:ring-0"><SelectValue placeholder="主体类" /></SelectTrigger>
                  <SelectContent className="border-border bg-bg-tertiary">{classes.map((cls) => (<SelectItem key={cls.id} value={cls.id}>{cls.label || cls.name}</SelectItem>))}</SelectContent>
                </Select>
                <span className="text-text-muted text-[10px]">→</span>
                <Select value={rc.relationId} onValueChange={(v) => updateRelationCondition(rc.key, { relationId: v })}>
                  <SelectTrigger className="h-7 flex-1 border-0 bg-transparent text-text-primary text-xs focus:ring-0"><SelectValue placeholder="关系" /></SelectTrigger>
                  <SelectContent className="border-border bg-bg-tertiary">{relations.map((r) => (<SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>))}</SelectContent>
                </Select>
                <span className="text-text-muted text-[10px]">→</span>
                <Select value={rc.targetClassId} onValueChange={(v) => updateRelationCondition(rc.key, { targetClassId: v })}>
                  <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[120px] focus:ring-0"><SelectValue placeholder="客体类" /></SelectTrigger>
                  <SelectContent className="border-border bg-bg-tertiary">{classes.map((cls) => (<SelectItem key={cls.id} value={cls.id}>{cls.label || cls.name}</SelectItem>))}</SelectContent>
                </Select>
                <button onClick={() => removeRelationCondition(rc.key)} className="rounded p-0.5 text-text-muted hover:text-accent-red shrink-0"><Trash2 className="h-3 w-3" /></button>
              </div>
            ))}
            {relationConditions.length === 0 && (<div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-4 text-center"><GitBranch className="mb-1.5 h-6 w-6 text-text-muted" /><p className="text-xs text-text-muted">暂无 IF 关系条件</p></div>)}
            <Button variant="outline" className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover" onClick={addRelationCondition}><Plus className="h-3.5 w-3.5" />添加关系条件</Button>
          </div>
          <Separator className="bg-border" />

          {/* THEN 结论 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between"><Label className="text-text-secondary text-xs font-medium">THEN 结论</Label><span className="text-[10px] text-text-muted">{conclusions.length} 条</span></div>
            {conclusions.map((c) => {
              const concProps = getClassProperties(c.classId)
              return (
                <div key={c.key} className="rounded-lg border border-border bg-bg-tertiary p-2">
                  <div className="flex items-center gap-2">
                    <Select value={c.classId} onValueChange={(v) => updateConclusion(c.key, { classId: v })}>
                      <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[120px] focus:ring-0"><SelectValue placeholder="选择类" /></SelectTrigger>
                      <SelectContent className="border-border bg-bg-tertiary">{classes.map((cls) => (<SelectItem key={cls.id} value={cls.id}>{cls.label || cls.name}</SelectItem>))}</SelectContent>
                    </Select>
                    <Select value={c.type} onValueChange={(v) => updateConclusion(c.key, { type: v as 'classify' | 'setProperty' })}>
                      <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[110px] focus:ring-0"><SelectValue /></SelectTrigger>
                      <SelectContent className="border-border bg-bg-tertiary"><SelectItem value="classify">分类 (classify)</SelectItem><SelectItem value="setProperty">设值 (setProperty)</SelectItem></SelectContent>
                    </Select>
                    {c.type === 'classify' ? (
                      <Select value={c.targetClassId} onValueChange={(v) => updateConclusion(c.key, { targetClassId: v })}>
                        <SelectTrigger className="h-7 flex-1 border-0 bg-transparent text-text-primary text-xs min-w-[120px] focus:ring-0"><SelectValue placeholder="目标类" /></SelectTrigger>
                        <SelectContent className="border-border bg-bg-tertiary">{classes.map((cls) => (<SelectItem key={cls.id} value={cls.id}>{cls.label || cls.name}</SelectItem>))}</SelectContent>
                      </Select>
                    ) : (
                      <Select value={c.propertyId} onValueChange={(v) => updateConclusion(c.key, { propertyId: v })}>
                        <SelectTrigger className="h-7 flex-1 border-0 bg-transparent text-text-primary text-xs min-w-[120px] focus:ring-0"><SelectValue placeholder="目标属性" /></SelectTrigger>
                        <SelectContent className="border-border bg-bg-tertiary">{concProps.map((p) => (<SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>))}</SelectContent>
                      </Select>
                    )}
                    <Input value={c.value} onChange={(e) => updateConclusion(c.key, { value: e.target.value })} className="h-7 w-24 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0" placeholder="值" />
                    <button onClick={() => removeConclusion(c.key)} className="rounded p-0.5 text-text-muted hover:text-accent-red shrink-0"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </div>
              )
            })}
            {conclusions.length === 0 && (<div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-4 text-center"><ArrowRight className="mb-1.5 h-6 w-6 text-text-muted" /><p className="text-xs text-text-muted">暂无 THEN 结论</p></div>)}
            <Button variant="outline" className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover" onClick={addConclusion}><Plus className="h-3.5 w-3.5" />添加结论</Button>
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button><Button className="bg-accent-purple hover:bg-accent-purple/90" onClick={handleSubmit} disabled={!name.trim()}>确定</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- 主页面 ----

export default function InferenceRulesPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)
  const classes = useOntologyStore((s) => s.classes)
  const properties = useOntologyStore((s) => s.properties)
  const relations = useOntologyStore((s) => s.relations)
  const inferenceRules = useOntologyStore((s) => s.inferenceRules)
  const inferenceRuleCreateDialogOpen = useOntologyStore((s) => s.inferenceRuleCreateDialogOpen)
  const setInferenceRuleCreateDialogOpen = useOntologyStore((s) => s.setInferenceRuleCreateDialogOpen)
  const deleteInferenceRule = useOntologyStore((s) => s.deleteInferenceRule)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null)
  const [deleteRuleId, setDeleteRuleId] = useState<string | null>(null)
  const [viewRuleId, setViewRuleId] = useState<string | null>(null)

  useEffect(() => { if (id) selectOntologyFromApi(id) }, [id, selectOntologyFromApi])
  useEffect(() => { if (inferenceRuleCreateDialogOpen) { handleCreate(); setInferenceRuleCreateDialogOpen(false) } }, [inferenceRuleCreateDialogOpen])

  const getClassName = (classId: string) => { const cls = classes.find((c) => c.id === classId); return cls?.label || cls?.name || classId }
  const getPropertyName = (propertyId: string) => { const prop = properties.find((p) => p.id === propertyId); return prop?.name || propertyId }
  const getRelationName = (relationId: string) => { const rel = relations.find((r) => r.id === relationId); return rel?.name || relationId }
  const getVariableClass = (variableId: string, rule: InferenceRule) => {
    const v = (rule.variables || []).find((v) => v.id === variableId)
    if (!v) return ''
    return getClassName(v.classId)
  }

  const rules = inferenceRules

  const handleCreate = () => { setEditingRuleId(null); setDialogOpen(true) }
  const handleEdit = (ruleId: string) => { setEditingRuleId(ruleId); setDialogOpen(true) }
  const handleDelete = () => { if (deleteRuleId) { deleteInferenceRule(deleteRuleId); setDeleteRuleId(null) } }
  const deleteTargetRule = deleteRuleId ? inferenceRules.find((r) => r.id === deleteRuleId) : null
  const viewRule = viewRuleId ? inferenceRules.find((r) => r.id === viewRuleId) : null

  return (
    <div className="flex h-full flex-col">
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      <div className="flex-1 overflow-auto p-6">
        {rules.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-text-muted">
            <Brain className="h-12 w-12 opacity-20" /><p className="text-sm">暂无推理规则</p>
            <Button className="gap-1.5 bg-accent-purple hover:bg-accent-purple/90" onClick={handleCreate}><Plus className="h-4 w-4" />新建规则</Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {rules.map((rule) => {
              const conds = rule.conditions || []
              const relConds = rule.relationConditions || []
              const concls = rule.conclusions || []
              return (
                <div key={rule.id} className="flex flex-col rounded-lg border bg-bg-secondary p-4 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300 cursor-pointer" onClick={() => setViewRuleId(rule.id)} style={{ animation: 'fadeInUp 0.4s ease forwards', animationDelay: `${0.1 + rules.indexOf(rule) * 0.05}s`, opacity: 0, borderColor: viewRuleId === rule.id ? '#a78bfa' : 'transparent' }} onMouseEnter={(e) => { if (viewRuleId !== rule.id) (e.currentTarget as HTMLElement).style.borderColor = '#a78bfa' }} onMouseLeave={(e) => { if (viewRuleId !== rule.id) (e.currentTarget as HTMLElement).style.borderColor = 'transparent' }}>
                  <div className="flex-1">
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-purple/15">
                        <Brain className="h-4 w-4 text-accent-purple" />
                      </div>
                      <h3 className="text-sm font-semibold text-text-primary">{rule.name}</h3>
                    </div>
                    {rule.description && <p className="mt-1 text-xs text-text-muted line-clamp-2">{rule.description}</p>}
                  </div>
                  {conds.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="flex flex-wrap gap-1">{conds.map((cond) => (<Badge key={cond.id} variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{getVariableClass(cond.variableId, rule)}.{getPropertyName(cond.propertyId)} {RULE_OPERATOR_LABELS[cond.operator]} {cond.value}{cond.operator === 'between' && cond.value2 ? ` ~ ${cond.value2}` : ''}</Badge>))}</div>
                    </div>
                  )}
                  {relConds.length > 0 && (
                    <div className="mt-1.5 space-y-1">
                      <div className="flex flex-wrap gap-1">{relConds.map((rc) => (<Badge key={rc.id} variant="outline" className="border-border bg-bg-tertiary text-[10px] text-text-secondary">{getVariableClass(rc.sourceVariableId, rule)} → {getRelationName(rc.relationId)} → {getVariableClass(rc.targetVariableId, rule)}</Badge>))}</div>
                    </div>
                  )}
                  {concls.length > 0 && (
                    <div className="mt-1.5 space-y-1">
                      <div className="flex flex-wrap gap-1">{concls.map((conc) => (<Badge key={conc.id} variant="outline" className="border-accent-green/30 bg-accent-green/10 text-[10px] text-accent-green">{conc.type === 'classify' ? `${getVariableClass(conc.variableId, rule)} → ${getClassName(conc.targetClassId || '')}` : `${getVariableClass(conc.variableId, rule)}.${getPropertyName(conc.propertyId || '')} = ${conc.value}`}</Badge>))}</div>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-border pt-3 mt-3">
                    <div className="flex items-center gap-1 text-[10px] text-text-muted">
                      <GanttChart className="h-3 w-3" />{conds.length} 条件
                      {relConds.length > 0 && <><GitBranch className="h-3 w-3 ml-1" />{relConds.length} 关系</>}
                      <ArrowRight className="h-3 w-3 ml-1" />{concls.length} 结论
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-text-primary" onClick={(e) => { e.stopPropagation(); handleEdit(rule.id) }}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-accent-red" onClick={(e) => { e.stopPropagation(); setDeleteRuleId(rule.id) }}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <RuleDialog open={dialogOpen} onOpenChange={setDialogOpen} ruleId={editingRuleId} />

      <AlertDialog open={!!deleteRuleId} onOpenChange={() => setDeleteRuleId(null)}>
        <AlertDialogContent className="border-border bg-bg-secondary"><AlertDialogHeader><AlertDialogTitle className="text-text-primary">确认删除</AlertDialogTitle><AlertDialogDescription className="text-text-muted">确定要删除规则「{deleteTargetRule?.name}」吗？</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-border bg-bg-tertiary text-text-secondary hover:bg-bg-hover">取消</AlertDialogCancel><AlertDialogAction className="bg-accent-red hover:bg-accent-red/90" onClick={handleDelete}>删除</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>

      <Sheet open={!!viewRuleId} onOpenChange={() => setViewRuleId(null)}>
        <SheetContent className="flex flex-col border-l border-border bg-bg-secondary p-0 sm:max-w-[420px] top-14 h-[calc(100%-3.5rem)] [&>button]:hidden">
          <SheetHeader className="shrink-0 border-b border-border px-5 py-4">
            <SheetTitle className="text-base text-text-primary">{viewRule?.name}</SheetTitle>
            {viewRule?.description && <p className="mt-1 text-xs text-text-muted">{viewRule.description}</p>}
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {viewRule && (viewRule.conditions || []).length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5"><GanttChart className="h-3.5 w-3.5 text-accent-cyan" /><span className="text-[10px] font-semibold uppercase tracking-wider text-accent-cyan">IF 属性条件</span></div>
                <div className="space-y-1">{(viewRule.conditions || []).map((cond) => (<div key={cond.id} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs"><span className="text-text-primary font-medium">{getVariableClass(cond.variableId, viewRule)}</span><span className="text-text-muted">.</span><span className="text-text-primary font-medium">{getPropertyName(cond.propertyId)}</span><span className="text-text-muted mx-1.5">{RULE_OPERATOR_LABELS[cond.operator]}</span><span className="text-accent-purple font-mono">{cond.value}{cond.operator === 'between' && cond.value2 ? ` ~ ${cond.value2}` : ''}</span></div>))}</div>
              </div>
            )}
            {viewRule && (viewRule.relationConditions || []).length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5"><GitBranch className="h-3.5 w-3.5 text-accent-cyan" /><span className="text-[10px] font-semibold uppercase tracking-wider text-accent-cyan">IF 关系条件</span></div>
                <div className="space-y-1">{(viewRule.relationConditions || []).map((rc) => (<div key={rc.id} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs"><span className="text-text-primary font-medium">{getVariableClass(rc.sourceVariableId, viewRule)}</span><span className="text-text-muted mx-1">→</span><span className="text-accent-purple font-medium">{getRelationName(rc.relationId)}</span><span className="text-text-muted mx-1">→</span><span className="text-text-primary font-medium">{getVariableClass(rc.targetVariableId, viewRule)}</span></div>))}</div>
              </div>
            )}
            {viewRule && (viewRule.conclusions || []).length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5"><ArrowRight className="h-3.5 w-3.5 text-accent-green" /><span className="text-[10px] font-semibold uppercase tracking-wider text-accent-green">THEN 结论</span></div>
                <div className="space-y-1">{(viewRule.conclusions || []).map((conc) => (<div key={conc.id} className="rounded-lg border border-border bg-bg-tertiary p-2.5 text-xs">{conc.type === 'classify' ? <><span className="text-text-primary font-medium">{getVariableClass(conc.variableId, viewRule)}</span><span className="text-text-muted mx-1">分类为</span><span className="text-accent-purple font-medium">{getClassName(conc.targetClassId || '')}</span></> : <><span className="text-text-primary font-medium">{getVariableClass(conc.variableId, viewRule)}</span><span className="text-text-muted">.</span><span className="text-text-primary font-medium">{getPropertyName(conc.propertyId || '')}</span><span className="text-text-muted mx-1">=</span><span className="text-accent-purple font-mono">{conc.value}</span></>}</div>))}</div>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}