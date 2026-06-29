import { useEffect, useState, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import type { InferenceRule, InferenceCondition, InferenceConclusion, RuleOperator } from '@/types'
import { RULE_OPERATOR_LABELS } from '@/types'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Brain, Plus, Trash2, Pencil, GanttChart, ArrowRight } from 'lucide-react'

// ---- 表单临时类型 ----

interface TempCondition {
  key: string
  propertyId: string
  operator: RuleOperator
  value: string
  value2: string
}

interface TempConclusion {
  key: string
  type: 'classify' | 'setProperty'
  targetClassId: string
  propertyId: string
  value: string
}

const DEFAULT_FORM = {
  name: '',
  description: '',
  priority: 1,
  classId: '',
}

// ---- 创建/编辑对话框 ----

interface RuleDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  ruleId: string | null
}

function RuleDialog({ open, onOpenChange, ruleId }: RuleDialogProps) {
  const { id: ontologyId } = useParams<{ id: string }>()
  const classes = useOntologyStore((s) => s.classes)
  const properties = useOntologyStore((s) => s.properties)
  const inferenceRules = useOntologyStore((s) => s.inferenceRules)
  const addInferenceRule = useOntologyStore((s) => s.addInferenceRule)
  const updateInferenceRule = useOntologyStore((s) => s.updateInferenceRule)

  const isEdit = !!ruleId
  const editingRule = ruleId ? inferenceRules.find((r) => r.id === ruleId) : undefined

  const [name, setName] = useState(DEFAULT_FORM.name)
  const [description, setDescription] = useState(DEFAULT_FORM.description)
  const [priority, setPriority] = useState(DEFAULT_FORM.priority)
  const [classId, setClassId] = useState(DEFAULT_FORM.classId)
  const [conditions, setConditions] = useState<TempCondition[]>([])
  const [conclusions, setConclusions] = useState<TempConclusion[]>([])

  useEffect(() => {
    if (editingRule) {
      setName(editingRule.name)
      setDescription(editingRule.description)
      setPriority(editingRule.priority)
      setClassId(editingRule.classId)
      setConditions(
        editingRule.conditions.map((c) => ({
          key: c.id,
          propertyId: c.propertyId,
          operator: c.operator,
          value: c.value,
          value2: c.value2 || '',
        })),
      )
      setConclusions(
        editingRule.conclusions.map((c) => ({
          key: c.id,
          type: c.type,
          targetClassId: c.targetClassId || '',
          propertyId: c.propertyId || '',
          value: c.value,
        })),
      )
    }
  }, [editingRule])

  const addCondition = () => {
    setConditions([
      ...conditions,
      { key: `cond-${Date.now()}`, propertyId: '', operator: 'eq' as RuleOperator, value: '', value2: '' },
    ])
  }

  const updateCondition = (key: string, updates: Partial<TempCondition>) => {
    setConditions(conditions.map((c) => (c.key === key ? { ...c, ...updates } : c)))
  }

  const removeCondition = (key: string) => {
    setConditions(conditions.filter((c) => c.key !== key))
  }

  const addConclusion = () => {
    setConclusions([
      ...conclusions,
      { key: `conc-${Date.now()}`, type: 'classify', targetClassId: '', propertyId: '', value: '' },
    ])
  }

  const updateConclusion = (key: string, updates: Partial<TempConclusion>) => {
    setConclusions(conclusions.map((c) => (c.key === key ? { ...c, ...updates } : c)))
  }

  const removeConclusion = (key: string) => {
    setConclusions(conclusions.filter((c) => c.key !== key))
  }

  const handleSubmit = () => {
    if (!name.trim() || !classId || !ontologyId) return

    const builtConditions: InferenceCondition[] = conditions
      .filter((c) => c.propertyId && c.value)
      .map((c) => ({
        id: c.key,
        propertyId: c.propertyId,
        operator: c.operator,
        value: c.value,
        value2: c.operator === 'between' && c.value2 ? c.value2 : undefined,
      }))

    const builtConclusions: InferenceConclusion[] = conclusions
      .filter((c) => c.value)
      .map((c) => ({
        id: c.key,
        type: c.type,
        targetClassId: c.type === 'classify' && c.targetClassId ? c.targetClassId : undefined,
        propertyId: c.type === 'setProperty' && c.propertyId ? c.propertyId : undefined,
        value: c.value,
      }))

    if (isEdit && ruleId) {
      updateInferenceRule(ruleId, {
        name: name.trim(),
        description: description.trim(),
        priority,
        classId,
        conditions: builtConditions,
        conclusions: builtConclusions,
      })
    } else {
      addInferenceRule({
        ontologyId,
        name: name.trim(),
        description: description.trim(),
        priority,
        classId,
        conditions: builtConditions,
        conclusions: builtConclusions,
      })
    }

    resetForm()
    onOpenChange(false)
  }

  const resetForm = () => {
    setName(DEFAULT_FORM.name)
    setDescription(DEFAULT_FORM.description)
    setPriority(DEFAULT_FORM.priority)
    setClassId(DEFAULT_FORM.classId)
    setConditions([])
    setConclusions([])
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) resetForm()
    onOpenChange(open)
  }

  const selectedClassProperties = properties.filter((p) => p.bindings.some((b: any) => b.classId === classId))

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="border-border bg-bg-secondary sm:max-w-[600px]" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-text-primary">
            {isEdit ? '编辑推理规则' : '新建推理规则'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
          {/* 基本信息 */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-text-secondary text-xs">
                  规则名称 <span className="text-accent-red">*</span>
                </Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：高价值客户分类"
                  className="border-border bg-bg-tertiary text-text-primary text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-text-secondary text-xs">
                  优先级 <span className="text-accent-red">*</span>
                </Label>
                <Input
                  type="number"
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value))}
                  className="border-border bg-bg-tertiary text-text-primary text-sm"
                  min={0}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-text-secondary text-xs">描述</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="描述这条规则的用途和触发条件"
                className="border-border bg-bg-tertiary text-text-primary text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-text-secondary text-xs">
                适用类 <span className="text-accent-red">*</span>
              </Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger className="border-border bg-bg-tertiary text-text-primary text-sm">
                  <SelectValue placeholder="选择规则适用的类" />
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
          </div>

          <Separator className="bg-border" />

          {/* IF 条件 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-text-secondary text-xs font-medium">IF 条件</Label>
              <span className="text-[10px] text-text-muted">{conditions.length} 条</span>
            </div>

            {conditions.map((c) => (
              <div key={c.key} className="flex items-center gap-2 rounded-lg border border-border bg-bg-tertiary p-2">
                <Select
                  value={c.propertyId}
                  onValueChange={(v) => updateCondition(c.key, { propertyId: v })}
                >
                  <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[100px] focus:ring-0">
                    <SelectValue placeholder="属性" />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-bg-tertiary">
                    {selectedClassProperties.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                    {properties
                      .filter((p) => !p.bindings.some((b: any) => b.classId === classId))
                      .map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} (其他类)
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>

                <Select
                  value={c.operator}
                  onValueChange={(v) => updateCondition(c.key, { operator: v as RuleOperator })}
                >
                  <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[80px] focus:ring-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-bg-tertiary">
                    {(Object.keys(RULE_OPERATOR_LABELS) as RuleOperator[]).map((op) => (
                      <SelectItem key={op} value={op}>
                        {RULE_OPERATOR_LABELS[op]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Input
                  value={c.value}
                  onChange={(e) => updateCondition(c.key, { value: e.target.value })}
                  className="h-7 flex-1 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                  placeholder="值"
                />

                {c.operator === 'between' && (
                  <Input
                    value={c.value2}
                    onChange={(e) => updateCondition(c.key, { value2: e.target.value })}
                    className="h-7 w-20 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                    placeholder="值2"
                  />
                )}

                <button
                  onClick={() => removeCondition(c.key)}
                  className="rounded p-0.5 text-text-muted hover:text-accent-red shrink-0"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}

            {conditions.length === 0 && (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-4 text-center">
                <GanttChart className="mb-1.5 h-6 w-6 text-text-muted" />
                <p className="text-xs text-text-muted">暂无 IF 条件</p>
              </div>
            )}

            <Button
              variant="outline"
              className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover hover:text-text-secondary"
              onClick={addCondition}
              disabled={!classId}
            >
              <Plus className="h-3.5 w-3.5" />
              添加条件
            </Button>
          </div>

          <Separator className="bg-border" />

          {/* THEN 结论 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-text-secondary text-xs font-medium">THEN 结论</Label>
              <span className="text-[10px] text-text-muted">{conclusions.length} 条</span>
            </div>

            {conclusions.map((c) => (
              <div key={c.key} className="rounded-lg border border-border bg-bg-tertiary p-2">
                <div className="flex items-center gap-2">
                  <Select
                    value={c.type}
                    onValueChange={(v) => updateConclusion(c.key, { type: v as 'classify' | 'setProperty' })}
                  >
                    <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs min-w-[110px] focus:ring-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-bg-tertiary">
                      <SelectItem value="classify">分类 (classify)</SelectItem>
                      <SelectItem value="setProperty">设值 (setProperty)</SelectItem>
                    </SelectContent>
                  </Select>

                  {c.type === 'classify' ? (
                    <Select
                      value={c.targetClassId}
                      onValueChange={(v) => updateConclusion(c.key, { targetClassId: v })}
                    >
                      <SelectTrigger className="h-7 flex-1 border-0 bg-transparent text-text-primary text-xs min-w-[120px] focus:ring-0">
                        <SelectValue placeholder="目标类" />
                      </SelectTrigger>
                      <SelectContent className="border-border bg-bg-tertiary">
                        {classes
                          .filter((cls) => cls.id !== classId)
                          .map((cls) => (
                            <SelectItem key={cls.id} value={cls.id}>
                              {cls.label || cls.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Select
                      value={c.propertyId}
                      onValueChange={(v) => updateConclusion(c.key, { propertyId: v })}
                    >
                      <SelectTrigger className="h-7 flex-1 border-0 bg-transparent text-text-primary text-xs min-w-[120px] focus:ring-0">
                        <SelectValue placeholder="目标属性" />
                      </SelectTrigger>
                      <SelectContent className="border-border bg-bg-tertiary">
                        {selectedClassProperties.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  <Input
                    value={c.value}
                    onChange={(e) => updateConclusion(c.key, { value: e.target.value })}
                    className="h-7 w-24 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                    placeholder="值"
                  />

                  <button
                    onClick={() => removeConclusion(c.key)}
                    className="rounded p-0.5 text-text-muted hover:text-accent-red shrink-0"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}

            {conclusions.length === 0 && (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-4 text-center">
                <ArrowRight className="mb-1.5 h-6 w-6 text-text-muted" />
                <p className="text-xs text-text-muted">暂无 THEN 结论</p>
              </div>
            )}

            <Button
              variant="outline"
              className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover hover:text-text-secondary"
              onClick={addConclusion}
              disabled={!classId}
            >
              <Plus className="h-3.5 w-3.5" />
              添加结论
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            className="bg-accent-purple hover:bg-accent-purple/90"
            onClick={handleSubmit}
            disabled={!name.trim() || !classId}
          >
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- 主页面 ----

export default function InferenceRulesPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntology = useOntologyStore((s) => s.selectOntology)
  const classes = useOntologyStore((s) => s.classes)
  const properties = useOntologyStore((s) => s.properties)
  const inferenceRules = useOntologyStore((s) => s.inferenceRules)
  const deleteInferenceRule = useOntologyStore((s) => s.deleteInferenceRule)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null)
  const [deleteRuleId, setDeleteRuleId] = useState<string | null>(null)

  useEffect(() => {
    if (id) selectOntology(id)
  }, [id, selectOntology])

  const getClassName = (classId: string) => {
    const cls = classes.find((c) => c.id === classId)
    return cls?.label || cls?.name || classId
  }

  const getPropertyName = (propertyId: string) => {
    const prop = properties.find((p) => p.id === propertyId)
    return prop?.name || propertyId
  }

  // 按优先级降序排列
  const sortedRules = useMemo(
    () => [...inferenceRules].sort((a, b) => b.priority - a.priority),
    [inferenceRules],
  )

  const handleCreate = () => {
    setEditingRuleId(null)
    setDialogOpen(true)
  }

  const handleEdit = (ruleId: string) => {
    setEditingRuleId(ruleId)
    setDialogOpen(true)
  }

  const handleDelete = () => {
    if (deleteRuleId) {
      deleteInferenceRule(deleteRuleId)
      setDeleteRuleId(null)
    }
  }

  const deleteTargetRule = deleteRuleId
    ? inferenceRules.find((r) => r.id === deleteRuleId)
    : null

  // 没有类时，提示先创建类
  if (classes.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-text-muted">
        <Brain className="h-12 w-12 opacity-30" />
        <p className="text-sm">请先创建至少一个 Class 后再添加推理规则。</p>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      {/* 顶部栏 */}
      <div className="flex items-center justify-between border-b border-border px-6 py-4">
        <div className="flex items-center gap-3">
          <Brain className="h-5 w-5 text-accent-purple" />
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-text-primary">推理规则</h1>
            <span className="text-xs text-text-muted">(Inference Rules)</span>
          </div>
          <Badge variant="outline" className="border-border bg-bg-tertiary text-xs text-text-secondary">
            {sortedRules.length} 条规则
          </Badge>
        </div>
        <Button className="gap-1.5 bg-accent-purple hover:bg-accent-purple/90" onClick={handleCreate}>
          <Plus className="h-4 w-4" />
          新建规则
        </Button>
      </div>

      {/* 内容区 */}
      <div className="flex-1 overflow-auto p-6">
        {sortedRules.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-text-muted">
            <Brain className="h-12 w-12 opacity-20" />
            <p className="text-sm">暂无推理规则</p>
            <p className="text-xs text-text-muted">
              点击「新建规则」创建基于 SWRL 的推理规则，根据条件自动分类或设置属性值。
            </p>
            <Button className="gap-1.5 bg-accent-purple hover:bg-accent-purple/90" onClick={handleCreate}>
              <Plus className="h-4 w-4" />
              新建规则
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedRules.map((rule) => (
              <div
                key={rule.id}
                className="rounded-lg border border-border bg-bg-secondary p-4 hover:border-border/80 transition-colors"
              >
                {/* 规则头部 */}
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-text-primary">{rule.name}</h3>
                      <Badge className="bg-accent-purple/20 text-accent-purple text-[10px] border-0">
                        优先级 {rule.priority}
                      </Badge>
                      <Badge variant="outline" className="border-border bg-bg-tertiary text-xs text-text-secondary">
                        {getClassName(rule.classId)}
                      </Badge>
                    </div>
                    {rule.description && (
                      <p className="mt-1 text-xs text-text-muted">{rule.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 ml-2 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-text-muted hover:text-text-primary"
                      onClick={() => handleEdit(rule.id)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-text-muted hover:text-accent-red"
                      onClick={() => setDeleteRuleId(rule.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* IF 条件 */}
                {rule.conditions.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <GanttChart className="h-3.5 w-3.5 text-accent-cyan" />
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-accent-cyan">IF</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rule.conditions.map((cond) => (
                        <Badge
                          key={cond.id}
                          variant="outline"
                          className="border-border bg-bg-tertiary text-xs text-text-secondary"
                        >
                          {getPropertyName(cond.propertyId)} {RULE_OPERATOR_LABELS[cond.operator]} {cond.value}
                          {cond.operator === 'between' && cond.value2 && ` ~ ${cond.value2}`}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* THEN 结论 */}
                {rule.conclusions.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <ArrowRight className="h-3.5 w-3.5 text-accent-green" />
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-accent-green">THEN</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rule.conclusions.map((conc) => (
                        <Badge
                          key={conc.id}
                          variant="outline"
                          className="border-accent-green/30 bg-accent-green/10 text-xs text-accent-green"
                        >
                          {conc.type === 'classify'
                            ? `分类为 ${getClassName(conc.targetClassId || '')}`
                            : `设置 ${getPropertyName(conc.propertyId || '')} = ${conc.value}`}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 创建/编辑对话框 */}
      <RuleDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        ruleId={editingRuleId}
      />

      {/* 删除确认对话框 */}
      <AlertDialog open={!!deleteRuleId} onOpenChange={() => setDeleteRuleId(null)}>
        <AlertDialogContent className="border-border bg-bg-secondary">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-text-primary">确认删除</AlertDialogTitle>
            <AlertDialogDescription className="text-text-muted">
              确定要删除规则「{deleteTargetRule?.name}」吗？此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-border bg-bg-tertiary text-text-secondary hover:bg-bg-hover">
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-accent-red hover:bg-accent-red/90"
              onClick={handleDelete}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}