import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { IconPicker } from '@/components/IconPicker'
import { ColorPicker } from '@/components/ColorPicker'
import { DATA_TYPE_LABELS } from '@/types'
import type { DataType, PropertyConstraint, RestrictionType, ClassRestriction } from '@/types'
import { RESTRICTION_TYPE_LABELS } from '@/types'
import { Plus, Info, Settings, ListPlus, Trash2, SlidersHorizontal, ShieldCheck, ArrowRightLeft } from 'lucide-react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  classId?: string | null
}

export function CreateClassDialog({ open, onOpenChange, classId }: Props) {
  const { id } = useParams<{ id: string }>()
  const classes = useOntologyStore((s) => s.classes)
  const relations = useOntologyStore((s) => s.relations)
  const addClass = useOntologyStore((s) => s.addClass)
  const updateClass = useOntologyStore((s) => s.updateClass)
  const addProperty = useOntologyStore((s) => s.addProperty)
  const updateProperty = useOntologyStore((s) => s.updateProperty)
  const updateRelation = useOntologyStore((s) => s.updateRelation)
  const storeProperties = useOntologyStore((s) => s.properties)

  const isEditMode = !!classId
  const editingClass = classId ? classes.find((c) => c.id === classId) : undefined

  const [name, setName] = useState('')
  const [label, setLabel] = useState('')
  const [description, setDescription] = useState('')
  const [icon, setIcon] = useState('Box')
  const [iconColor, setIconColor] = useState('#a78bfa')
  const [parentClassId, setParentClassId] = useState('')
  const [isDeprecated, setIsDeprecated] = useState(false)
  const [borderStyle, setBorderStyle] = useState<'solid' | 'dashed'>('solid')
  const [versionInfo, setVersionInfo] = useState('')
  const [seeAlso, setSeeAlso] = useState('')
  const [disjointClassIds, setDisjointClassIds] = useState<string[]>([])
  const [equivalentClassIds, setEquivalentClassIds] = useState<string[]>([])
  const [disjointUnionOf, setDisjointUnionOf] = useState<string[]>([])
  const [hasKey, setHasKey] = useState<string[]>([])

  // 属性相关状态
  interface TempProperty {
    key: string
    name: string
    description: string
    dataType: string
    required: boolean
    defaultValue: string
    constraints: PropertyConstraint
  }
  const [tempProperties, setTempProperties] = useState<TempProperty[]>([])

  const addTempProperty = () => {
    setTempProperties([...tempProperties, {
      key: `prop-${Date.now()}`,
      name: '',
      description: '',
      dataType: 'text',
      required: false,
      defaultValue: '',
      constraints: {},
    }])
  }

  const updateTempProperty = (key: string, updates: Partial<TempProperty>) => {
    setTempProperties(tempProperties.map((p) => (p.key === key ? { ...p, ...updates } : p)))
  }

  const removeTempProperty = (key: string) => {
    setTempProperties(tempProperties.filter((p) => p.key !== key))
    setExpandedConstraintKey(null)
  }

  // 约束编辑弹窗状态
  const [expandedConstraintKey, setExpandedConstraintKey] = useState<string | null>(null)

  // 类级约束状态
  interface TempRestriction {
    key: string
    type: RestrictionType
    relationId: string
    targetClassId: string
    cardinality: string
    value: string
  }
  const [tempRestrictions, setTempRestrictions] = useState<TempRestriction[]>([])

  const addTempRestriction = () => {
    setTempRestrictions([...tempRestrictions, {
      key: `restr-${Date.now()}`,
      type: 'someValuesFrom',
      relationId: '',
      targetClassId: '',
      cardinality: '',
      value: '',
    }])
  }

  const updateTempRestriction = (key: string, updates: Partial<TempRestriction>) => {
    setTempRestrictions(tempRestrictions.map((r) => (r.key === key ? { ...r, ...updates } : r)))
  }

  const removeTempRestriction = (key: string) => {
    setTempRestrictions(tempRestrictions.filter((r) => r.key !== key))
  }

  // 关系端点状态
  interface TempEndpoint {
    key: string
    relationId: string
    otherClassId: string
    direction: 'source' | 'target'
  }
  const [tempEndpoints, setTempEndpoints] = useState<TempEndpoint[]>([])

  const addTempEndpoint = () => {
    setTempEndpoints([...tempEndpoints, {
      key: `ep-${Date.now()}`,
      relationId: '',
      otherClassId: '',
      direction: 'source',
    }])
  }

  const updateTempEndpoint = (key: string, updates: Partial<TempEndpoint>) => {
    setTempEndpoints(tempEndpoints.map((r) => (r.key === key ? { ...r, ...updates } : r)))
  }

  const removeTempEndpoint = (key: string) => {
    setTempEndpoints(tempEndpoints.filter((r) => r.key !== key))
  }

  useEffect(() => {
    if (editingClass) {
      setName(editingClass.name)
      setLabel(editingClass.label || '')
      setDescription(editingClass.description)
      setIcon(editingClass.icon)
      setIconColor(editingClass.iconColor)
      setParentClassId(editingClass.parentClassId || '')
      setIsDeprecated(editingClass.isDeprecated)
      setBorderStyle(editingClass.borderStyle || 'solid')
      setVersionInfo(editingClass.versionInfo || '')
      setSeeAlso(editingClass.seeAlso || '')
      setDisjointClassIds(editingClass.disjointClassIds || [])
      setEquivalentClassIds(editingClass.equivalentClassIds || [])
      setDisjointUnionOf(editingClass.disjointUnionOf || [])
      setHasKey(editingClass.hasKey || [])
      setTempProperties([])
      setTempRestrictions(
        (editingClass.restrictions || []).map((r) => ({
          key: r.id,
          type: r.type,
          relationId: r.relationId,
          targetClassId: r.targetClassId || '',
          cardinality: r.cardinality?.toString() || '',
          value: r.value || '',
        }))
      )
      // 加载该类的已有关系端点
      const eps: TempEndpoint[] = []
      relations.forEach((rel) => {
        rel.endpoints.forEach((ep, i) => {
          if (ep.sourceClassId === editingClass.id) {
            eps.push({ key: `ep-${rel.id}-${i}`, relationId: rel.id, otherClassId: ep.targetClassId, direction: 'source' })
          } else if (ep.targetClassId === editingClass.id) {
            eps.push({ key: `ep-${rel.id}-${i}`, relationId: rel.id, otherClassId: ep.sourceClassId, direction: 'target' })
          }
        })
      })
      setTempEndpoints(eps)
    }
  }, [editingClass])

  const handleSubmit = () => {
    if (!name.trim() || !description.trim() || !id) return

    if (isEditMode && classId) {
      const newPropIds = tempProperties.map((p) => {
        // 已有属性：追加绑定
        const existing = storeProperties.find((sp) => sp.name === p.name.trim())
        if (existing && existing.name) {
          const newBinding = { classId, required: p.required, defaultValue: p.defaultValue.trim() || undefined, constraints: Object.keys(p.constraints).length > 0 ? { ...p.constraints } : undefined }
          updateProperty(existing.id, { bindings: [...existing.bindings, newBinding] })
          return existing.id
        }
        // 新属性
        return addProperty({
          ontologyId: id,
          bindings: [{ classId, required: p.required, defaultValue: p.defaultValue.trim() || undefined, constraints: Object.keys(p.constraints).length > 0 ? { ...p.constraints } : undefined }],
          name: p.name.trim(),
          description: p.description.trim(),
          dataType: p.dataType as any,
        })
      })
      const existingPropIds = editingClass?.properties || []
      const newRestrictions: ClassRestriction[] = tempRestrictions
        .filter((r) => r.relationId)
        .map((r) => {
          const base = {
            id: r.key,
            type: r.type,
            relationId: r.relationId,
          }
          if (r.type === 'someValuesFrom' || r.type === 'allValuesFrom') {
            return { ...base, targetClassId: r.targetClassId || undefined }
          }
          if (r.type === 'minCardinality' || r.type === 'maxCardinality' || r.type === 'exactCardinality') {
            return { ...base, cardinality: r.cardinality ? Number(r.cardinality) : undefined }
          }
          return { ...base, value: r.value || undefined }
        })
      updateClass(classId, {
        name: name.trim(),
        label: label.trim() || undefined,
        description: description.trim(),
        icon: icon || 'Box',
        iconColor,
        parentClassId: parentClassId || undefined,
        isDeprecated,
        borderStyle,
        versionInfo: versionInfo.trim() || undefined,
        seeAlso: seeAlso.trim() || undefined,
        disjointClassIds,
        equivalentClassIds,
        disjointUnionOf,
        hasKey,
        properties: [...existingPropIds, ...newPropIds],
        restrictions: newRestrictions,
      })

      // 保存关系端点变更
      const affectedRelIds = new Set([
        ...tempEndpoints.map((e) => e.relationId),
        ...relations.filter((r) => r.endpoints.some((ep) => ep.sourceClassId === classId || ep.targetClassId === classId)).map((r) => r.id),
      ])
      affectedRelIds.forEach((relId) => {
        if (!relId) return
        const rel = relations.find((r) => r.id === relId)
        if (!rel) return
        // 保留不涉及当前类的端点，添加新的
        const otherEndpoints = rel.endpoints.filter((ep) => ep.sourceClassId !== classId && ep.targetClassId !== classId)
        const newEndpoints = tempEndpoints
          .filter((e) => e.relationId === relId && e.otherClassId)
          .map((e) => e.direction === 'source'
            ? { sourceClassId: classId, targetClassId: e.otherClassId }
            : { sourceClassId: e.otherClassId, targetClassId: classId })
        updateRelation(relId, { endpoints: [...otherEndpoints, ...newEndpoints] })
      })
    } else {
      const classId2 = `${id}-class-${Date.now()}`
      const newPropIds = tempProperties.map((p) => {
        const existing = storeProperties.find((sp) => sp.name === p.name.trim())
        if (existing && existing.name) {
          const newBinding = { classId: classId2, required: p.required, defaultValue: p.defaultValue.trim() || undefined, constraints: Object.keys(p.constraints).length > 0 ? { ...p.constraints } : undefined }
          updateProperty(existing.id, { bindings: [...existing.bindings, newBinding] })
          return existing.id
        }
        return addProperty({
          ontologyId: id,
          bindings: [{ classId: classId2, required: p.required, defaultValue: p.defaultValue.trim() || undefined, constraints: Object.keys(p.constraints).length > 0 ? { ...p.constraints } : undefined }],
          name: p.name.trim(),
          description: p.description.trim(),
          dataType: p.dataType as any,
        })
      })
      const newRestrictions: ClassRestriction[] = tempRestrictions
        .filter((r) => r.relationId)
        .map((r) => {
          const base = {
            id: r.key,
            type: r.type,
            relationId: r.relationId,
          }
          if (r.type === 'someValuesFrom' || r.type === 'allValuesFrom') {
            return { ...base, targetClassId: r.targetClassId || undefined }
          }
          if (r.type === 'minCardinality' || r.type === 'maxCardinality' || r.type === 'exactCardinality') {
            return { ...base, cardinality: r.cardinality ? Number(r.cardinality) : undefined }
          }
          return { ...base, value: r.value || undefined }
        })
      addClass({
        ontologyId: id,
        name: name.trim(),
        label: label.trim() || undefined,
        description: description.trim(),
        icon: icon || 'Box',
        iconColor,
        properties: newPropIds,
        parentClassId: parentClassId || undefined,
        isDeprecated,
        borderStyle,
        versionInfo: versionInfo.trim() || undefined,
        seeAlso: seeAlso.trim() || undefined,
        disjointClassIds,
        equivalentClassIds,
        disjointUnionOf,
        hasKey,
        restrictions: newRestrictions,
      })
    }

    resetForm()
    onOpenChange(false)
  }

  const resetForm = () => {
    setName('')
    setLabel('')
    setDescription('')
    setIcon('Box')
    setIconColor('#a78bfa')
    setParentClassId('')
    setIsAbstract(false)
    setIsDeprecated(false)
    setBorderStyle('solid')
    setVersionInfo('')
    setSeeAlso('')
    setDisjointClassIds([])
    setTempProperties([])
    setExpandedConstraintKey(null)
    setTempRestrictions([])
    setTempEndpoints([])
    setStateMachinePropId('')
    setTempStates([])
    setTempTransitions([])
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) resetForm()
    onOpenChange(open)
  }

  // 阻止点击外部时关闭弹窗，允许用户在不选择父类的情况下继续操作
  const availableClasses = classes.filter((c) => c.name !== name.trim())
  const availableProperties = storeProperties

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="border-border bg-bg-secondary sm:max-w-[640px]" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-text-primary">
            {isEditMode ? '编辑 Class' : '创建 Class'}
          </DialogTitle>
          <DialogDescription className="text-text-muted">
            {isEditMode
              ? '修改类的定义和属性。所有修改将即时生效。'
              : '在本体中创建一个新的类定义。参考 OWL 标准和 Protege 提供完整的类元数据。'}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="basic" className="w-full">
          <TabsList className="grid w-full grid-cols-5 bg-bg-tertiary">
            <TabsTrigger value="basic" className="gap-1.5 text-xs">
              <Info className="h-3.5 w-3.5" />
              基本信息
            </TabsTrigger>
            <TabsTrigger value="relations" className="gap-1.5 text-xs">
              <ArrowRightLeft className="h-3.5 w-3.5" />
              关系
            </TabsTrigger>
            <TabsTrigger value="properties" className="gap-1.5 text-xs">
              属性信息
            </TabsTrigger>
            <TabsTrigger value="restrictions" className="gap-1.5 text-xs">
              约束信息
            </TabsTrigger>
            <TabsTrigger value="advanced" className="gap-1.5 text-xs">
              <Settings className="h-3.5 w-3.5" />
              高级选项
            </TabsTrigger>
          </TabsList>

          <ScrollArea className="h-[420px] pr-2">
            <TabsContent value="basic" className="mt-4 space-y-4">
              {/* 名称 + 标签 并排 */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-text-secondary text-xs">
                    名称 <span className="text-accent-red">*</span>
                  </Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="例如：User, Product"
                    className="border-border bg-bg-tertiary text-text-primary font-mono text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="label" className="text-text-secondary text-xs">
                    标签
                  </Label>
                  <Input
                    id="label"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="人类可读的显示名称"
                    className="border-border bg-bg-tertiary text-text-primary"
                  />
                </div>
              </div>

              {/* 描述 */}
              <div className="space-y-1.5">
                <Label htmlFor="description" className="text-text-secondary text-xs">
                  描述 <span className="text-accent-red">*</span>
                </Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="描述这个类的用途和含义"
                  className="min-h-[80px] border-border bg-bg-tertiary text-text-primary"
                />
              </div>

              {/* 父类 + 边框样式 并排 */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="parentClass" className="text-text-secondary text-xs">父类</Label>
                  <div className="rounded-lg border border-border bg-bg-tertiary p-2">
                    <Select value={parentClassId} onValueChange={setParentClassId}>
                      <SelectTrigger className="border-0 bg-transparent text-text-primary h-8 text-xs">
                        <SelectValue placeholder="无（顶层类）" />
                      </SelectTrigger>
                      <SelectContent className="border-border bg-bg-tertiary">
                        {availableClasses.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.icon} {c.label || c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-text-secondary text-xs">边框样式</Label>
                  <div className="rounded-lg border border-border bg-bg-tertiary p-2">
                    <ToggleGroup
                      type="single"
                      value={borderStyle}
                      onValueChange={(v) => v && setBorderStyle(v as 'solid' | 'dashed')}
                      className="gap-1"
                    >
                      <ToggleGroupItem value="solid" className="h-8 gap-1.5 px-3 text-xs data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple">
                        <svg width="20" height="4" viewBox="0 0 20 4"><line x1="0" y1="2" x2="20" y2="2" stroke="currentColor" strokeWidth="3"/></svg>
                        实线
                      </ToggleGroupItem>
                      <ToggleGroupItem value="dashed" className="h-8 gap-1.5 px-3 text-xs data-[state=on]:bg-accent-purple/20 data-[state=on]:text-accent-purple">
                        <svg width="20" height="4" viewBox="0 0 20 4"><line x1="0" y1="2" x2="6" y2="2" stroke="currentColor" strokeWidth="3"/><line x1="10" y1="2" x2="16" y2="2" stroke="currentColor" strokeWidth="3"/></svg>
                        虚线
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                </div>
              </div>

              {/* 图标 + 颜色 */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-text-secondary text-xs">图标</Label>
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-bg-tertiary p-2.5">
                    <IconPicker value={icon} color={iconColor} onChange={setIcon} onColorChange={setIconColor} />
                    <Input
                      value={icon}
                      onChange={(e) => setIcon(e.target.value)}
                      className="h-8 flex-1 border-0 bg-transparent font-mono text-xs text-text-primary"
                      placeholder="Box"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-text-secondary text-xs">颜色</Label>
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-bg-tertiary p-2.5">
                    <ColorPicker value={iconColor} onChange={setIconColor} />
                    <Input
                      value={iconColor}
                      onChange={(e) => setIconColor(e.target.value)}
                      className="h-8 flex-1 border-0 bg-transparent font-mono text-xs text-text-primary"
                      placeholder="#a78bfa"
                    />
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="relations" className="mt-4 space-y-3">
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-bg-tertiary">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">关系</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">方向</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">关联类</th>
                      <th className="px-3 py-2 text-center font-medium text-text-muted w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {tempEndpoints.map((ep) => (
                      <tr key={ep.key} className="border-b border-border last:border-0">
                        <td className="px-3 py-1.5">
                          <Select
                            value={ep.relationId}
                            onValueChange={(v) => updateTempEndpoint(ep.key, { relationId: v })}
                          >
                            <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 min-w-[120px] focus:ring-0">
                              <SelectValue placeholder="选择关系" />
                            </SelectTrigger>
                            <SelectContent className="border-border bg-bg-tertiary">
                              {relations.filter((rel) => rel.ontologyId === id).map((rel) => (
                                <SelectItem key={rel.id} value={rel.id}>{rel.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5">
                          <Select
                            value={ep.direction}
                            onValueChange={(v) => updateTempEndpoint(ep.key, { direction: v as 'source' | 'target' })}
                          >
                            <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 min-w-[100px] focus:ring-0">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="border-border bg-bg-tertiary">
                              <SelectItem value="source">{label || name} →</SelectItem>
                              <SelectItem value="target">→ {label || name}</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5">
                          <Select
                            value={ep.otherClassId}
                            onValueChange={(v) => updateTempEndpoint(ep.key, { otherClassId: v })}
                          >
                            <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 min-w-[120px] focus:ring-0">
                              <SelectValue placeholder="选择类" />
                            </SelectTrigger>
                            <SelectContent className="border-border bg-bg-tertiary">
                              {classes.filter((c) => c.id !== (editingClass?.id || '') && c.name !== name.trim()).map((c) => (
                                <SelectItem key={c.id} value={c.id}>{c.label || c.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <button
                            onClick={() => removeTempEndpoint(ep.key)}
                            className="rounded p-0.5 text-text-muted hover:text-accent-red"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {tempEndpoints.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-8 text-center">
                  <ArrowRightLeft className="mb-2 h-8 w-8 text-text-muted" />
                  <p className="text-xs text-text-muted">暂无关系定义</p>
                  <p className="mt-0.5 text-[10px] text-text-muted">添加此类的关联关系，连接到其他类</p>
                </div>
              )}

              <Button
                variant="outline"
                className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover hover:text-text-secondary"
                onClick={addTempEndpoint}
              >
                <Plus className="h-3.5 w-3.5" />
                添加关系
              </Button>
            </TabsContent>

            <TabsContent value="properties" className="mt-4 space-y-3">
              {/* 可编辑表格 */}
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-bg-tertiary">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">名称</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">类型</th>
                      <th className="px-3 py-2 text-center font-medium text-text-muted w-14">必填</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">默认值</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">注释</th>
                      <th className="px-3 py-2 text-center font-medium text-text-muted w-16">约束</th>
                      <th className="px-3 py-2 text-center font-medium text-text-muted w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* 已有属性行 */}
                    {tempProperties.map((p) => (
                      <tr key={p.key} className={`border-b border-border last:border-0 transition-opacity duration-200 ${expandedConstraintKey && expandedConstraintKey !== p.key ? 'opacity-30' : expandedConstraintKey === p.key ? 'bg-accent-purple/10' : ''}`}>
                        <td className="px-3 py-1.5">
                          <Select
                            value={p.name}
                            onValueChange={(v) => {
                              if (v === '__new__') {
                                updateTempProperty(p.key, { name: '' })
                                return
                              }
                              const existing = storeProperties.find((sp) => sp.name === v)
                              if (existing) {
                                updateTempProperty(p.key, {
                                  name: existing.name,
                                  dataType: existing.dataType,
                                  description: existing.description,
                                })
                              }
                            }}
                          >
                            <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 min-w-[120px] focus:ring-0">
                              <SelectValue placeholder="选择属性" />
                            </SelectTrigger>
                            <SelectContent className="border-border bg-bg-tertiary">
                              {[...new Map(storeProperties.map((sp) => [sp.name, sp])).values()].map((sp) => (
                                <SelectItem key={sp.id} value={sp.name}>
                                  {sp.name}
                                  <span className="text-text-muted ml-2">({DATA_TYPE_LABELS[sp.dataType as DataType] || sp.dataType})</span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5">
                          <Select
                            value={p.dataType}
                            onValueChange={(v) => updateTempProperty(p.key, { dataType: v })}
                          >
                            <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 min-w-[80px] focus:ring-0">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="border-border bg-bg-tertiary">
                              {(Object.keys(DATA_TYPE_LABELS) as DataType[]).map((t) => (
                                <SelectItem key={t} value={t}>{DATA_TYPE_LABELS[t]}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <Checkbox
                            checked={p.required}
                            onCheckedChange={(v) => updateTempProperty(p.key, { required: !!v })}
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          {p.dataType === 'boolean' ? (
                            <Switch
                              checked={p.defaultValue === 'true'}
                              onCheckedChange={(v) => updateTempProperty(p.key, { defaultValue: v ? 'true' : 'false' })}
                              className="scale-75"
                            />
                          ) : p.dataType === 'integer' || p.dataType === 'decimal' ? (
                            <Input
                              type="number"
                              step={p.dataType === 'integer' ? '1' : '0.01'}
                              value={p.defaultValue}
                              onChange={(e) => updateTempProperty(p.key, { defaultValue: e.target.value })}
                              className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                              placeholder="-"
                            />
                          ) : p.dataType === 'date' ? (
                            <Input
                              type="date"
                              value={p.defaultValue}
                              onChange={(e) => updateTempProperty(p.key, { defaultValue: e.target.value })}
                              className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                            />
                          ) : p.dataType === 'datetime' ? (
                            <Input
                              type="datetime-local"
                              value={p.defaultValue}
                              onChange={(e) => updateTempProperty(p.key, { defaultValue: e.target.value })}
                              className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                            />
                          ) : (
                            <Input
                              value={p.defaultValue}
                              onChange={(e) => updateTempProperty(p.key, { defaultValue: e.target.value })}
                              className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                              placeholder="-"
                            />
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          <Input
                            value={p.description}
                            onChange={(e) => updateTempProperty(p.key, { description: e.target.value })}
                            className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                            placeholder="注释"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-center relative">
                          <button
                            onClick={() => setExpandedConstraintKey(expandedConstraintKey === p.key ? null : p.key)}
                            className={`rounded p-0.5 ${Object.keys(p.constraints).length > 0 ? 'text-accent-purple' : 'text-text-muted hover:text-text-secondary'}`}
                            title="约束条件"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                          </button>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <button
                            onClick={() => removeTempProperty(p.key)}
                            className="rounded p-0.5 text-text-muted hover:text-accent-red"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 约束编辑弹窗 */}
              {expandedConstraintKey && (() => {
                const prop = tempProperties.find((p) => p.key === expandedConstraintKey)
                if (!prop) return null
                const c = prop.constraints
                const dt = prop.dataType
                const setC = (updates: Partial<PropertyConstraint>) =>
                  updateTempProperty(prop.key, { constraints: { ...c, ...updates } })

                return (
                  <div className="rounded-lg border border-accent-purple/30 bg-bg-tertiary p-3 space-y-3">
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-accent-purple" />
                      <span className="text-xs font-medium text-accent-purple">
                        约束条件 — {prop.name || '(未命名属性)'}
                      </span>
                      <span className="text-[10px] text-text-muted ml-auto">
                        {DATA_TYPE_LABELS[dt as DataType] || dt}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* 文本类型约束 */}
                      {dt === 'text' && (
                        <>
                          <div className="space-y-1">
                            <label className="text-[10px] text-text-muted">最小长度</label>
                            <Input
                              type="number"
                              value={c.minLength ?? ''}
                              onChange={(e) => setC({ minLength: e.target.value ? Number(e.target.value) : undefined })}
                              className="h-7 border-border bg-bg-secondary text-text-primary text-xs"
                              placeholder="不限"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-text-muted">最大长度</label>
                            <Input
                              type="number"
                              value={c.maxLength ?? ''}
                              onChange={(e) => setC({ maxLength: e.target.value ? Number(e.target.value) : undefined })}
                              className="h-7 border-border bg-bg-secondary text-text-primary text-xs"
                              placeholder="不限"
                            />
                          </div>
                          <div className="col-span-2 space-y-1">
                            <label className="text-[10px] text-text-muted">正则模式</label>
                            <Input
                              value={c.pattern ?? ''}
                              onChange={(e) => setC({ pattern: e.target.value || undefined })}
                              className="h-7 border-border bg-bg-secondary text-text-primary font-mono text-xs"
                              placeholder="例如：^[a-zA-Z0-9_]+$"
                            />
                          </div>
                        </>
                      )}

                      {/* 数值类型约束 */}
                      {(dt === 'integer' || dt === 'decimal') && (
                        <>
                          <div className="space-y-1">
                            <label className="text-[10px] text-text-muted">最小值</label>
                            <Input
                              type="number"
                              step={dt === 'integer' ? '1' : '0.01'}
                              value={c.minValue ?? ''}
                              onChange={(e) => setC({ minValue: e.target.value ? Number(e.target.value) : undefined })}
                              className="h-7 border-border bg-bg-secondary text-text-primary text-xs"
                              placeholder="不限"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-text-muted">最大值</label>
                            <Input
                              type="number"
                              step={dt === 'integer' ? '1' : '0.01'}
                              value={c.maxValue ?? ''}
                              onChange={(e) => setC({ maxValue: e.target.value ? Number(e.target.value) : undefined })}
                              className="h-7 border-border bg-bg-secondary text-text-primary text-xs"
                              placeholder="不限"
                            />
                          </div>
                        </>
                      )}

                      {/* 日期类型约束 */}
                      {(dt === 'date' || dt === 'datetime') && (
                        <>
                          <div className="space-y-1">
                            <label className="text-[10px] text-text-muted">最早日期</label>
                            <Input
                              type={dt === 'date' ? 'date' : 'datetime-local'}
                              value={c.minDate ?? ''}
                              onChange={(e) => setC({ minDate: e.target.value || undefined })}
                              className="h-7 border-border bg-bg-secondary text-text-primary text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-text-muted">最晚日期</label>
                            <Input
                              type={dt === 'date' ? 'date' : 'datetime-local'}
                              value={c.maxDate ?? ''}
                              onChange={(e) => setC({ maxDate: e.target.value || undefined })}
                              className="h-7 border-border bg-bg-secondary text-text-primary text-xs"
                            />
                          </div>
                        </>
                      )}

                      {/* 枚举值（所有类型通用） */}
                      <div className="col-span-2 space-y-1">
                        <label className="text-[10px] text-text-muted">
                          枚举值（逗号分隔，留空表示不限）
                        </label>
                        <Input
                          value={c.enumValues?.join(', ') ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value
                            const values = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : undefined
                            setC({ enumValues: values })
                          }}
                          className="h-7 border-border bg-bg-secondary text-text-primary text-xs"
                          placeholder="例如：草稿, 审核中, 已发布"
                        />
                      </div>
                    </div>
                  </div>
                )
              })()}

              {tempProperties.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-8 text-center">
                  <ListPlus className="mb-2 h-8 w-8 text-text-muted" />
                  <p className="text-xs text-text-muted">暂无属性</p>
                  <p className="mt-0.5 text-[10px] text-text-muted">
                    点击下方按钮添加属性
                  </p>
                </div>
              )}

              <Button
                variant="outline"
                className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover hover:text-text-secondary"
                onClick={addTempProperty}
              >
                <Plus className="h-3.5 w-3.5" />
                添加属性
              </Button>
            </TabsContent>

            <TabsContent value="restrictions" className="mt-4 space-y-3">
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-bg-tertiary">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">类型</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">关系</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">约束值</th>
                      <th className="px-3 py-2 text-center font-medium text-text-muted w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {tempRestrictions.map((r) => {
                      const needsTarget = r.type === 'someValuesFrom' || r.type === 'allValuesFrom'
                      const needsCardinality = r.type === 'minCardinality' || r.type === 'maxCardinality' || r.type === 'exactCardinality'
                      const needsValue = r.type === 'hasValue'

                      return (
                        <tr key={r.key} className="border-b border-border last:border-0">
                          <td className="px-3 py-1.5">
                            <Select
                              value={r.type}
                              onValueChange={(v) => updateTempRestriction(r.key, { type: v as RestrictionType })}
                            >
                              <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 min-w-[140px] focus:ring-0">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="border-border bg-bg-tertiary">
                                {(Object.keys(RESTRICTION_TYPE_LABELS) as RestrictionType[]).map((t) => (
                                  <SelectItem key={t} value={t}>{RESTRICTION_TYPE_LABELS[t]}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-3 py-1.5">
                            <Select
                              value={r.relationId}
                              onValueChange={(v) => updateTempRestriction(r.key, { relationId: v })}
                            >
                              <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 min-w-[120px] focus:ring-0">
                                <SelectValue placeholder="选择关系" />
                              </SelectTrigger>
                              <SelectContent className="border-border bg-bg-tertiary">
                                {relations
                                  .filter((rel) => rel.ontologyId === id)
                                  .map((rel) => (
                                    <SelectItem key={rel.id} value={rel.id}>
                                      {rel.name}
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-3 py-1.5">
                            {needsTarget && (
                              <Select
                                value={r.targetClassId}
                                onValueChange={(v) => updateTempRestriction(r.key, { targetClassId: v })}
                              >
                                <SelectTrigger className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 min-w-[120px] focus:ring-0">
                                  <SelectValue placeholder="目标类" />
                                </SelectTrigger>
                                <SelectContent className="border-border bg-bg-tertiary">
                                  {classes
                                    .filter((c) => c.name !== name.trim())
                                    .map((c) => (
                                      <SelectItem key={c.id} value={c.id}>
                                        {c.label || c.name}
                                      </SelectItem>
                                    ))}
                                </SelectContent>
                              </Select>
                            )}
                            {needsCardinality && (
                              <Input
                                type="number"
                                min="0"
                                value={r.cardinality}
                                onChange={(e) => updateTempRestriction(r.key, { cardinality: e.target.value })}
                                className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                                placeholder="数量"
                              />
                            )}
                            {needsValue && (
                              <Input
                                value={r.value}
                                onChange={(e) => updateTempRestriction(r.key, { value: e.target.value })}
                                className="h-7 border-0 bg-transparent text-text-primary text-xs px-0 focus-visible:ring-0"
                                placeholder="固定值"
                              />
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <button
                              onClick={() => removeTempRestriction(r.key)}
                              className="rounded p-0.5 text-text-muted hover:text-accent-red"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {tempRestrictions.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-8 text-center">
                  <ShieldCheck className="mb-2 h-8 w-8 text-text-muted" />
                  <p className="text-xs text-text-muted">暂无约束</p>
                  <p className="mt-0.5 text-[10px] text-text-muted">
                    为类添加 OWL 约束，约束实例必须满足的条件
                  </p>
                </div>
              )}

              <Button
                variant="outline"
                className="w-full gap-1.5 border-dashed border-border bg-bg-tertiary text-xs text-text-muted hover:bg-bg-hover hover:text-text-secondary"
                onClick={addTempRestriction}
              >
                <Plus className="h-3.5 w-3.5" />
                添加约束
              </Button>

              <div className="rounded-lg border border-border bg-bg-tertiary/50 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  约束类型说明
                </div>
                <ul className="space-y-1 text-xs text-text-muted">
                  <li>• <span className="text-text-secondary font-mono">存在性 (some)</span> — 必须至少关联一个指定类型的实例</li>
                  <li>• <span className="text-text-secondary font-mono">全称性 (only)</span> — 通过该关系关联的实例必须是指定类型</li>
                  <li>• <span className="text-text-secondary font-mono">最少基数 (min)</span> — 通过该关系关联的实例至少 N 个</li>
                  <li>• <span className="text-text-secondary font-mono">最多基数 (max)</span> — 通过该关系关联的实例最多 N 个</li>
                  <li>• <span className="text-text-secondary font-mono">精确基数 (exactly)</span> — 通过该关系关联的实例恰好 N 个</li>
                  <li>• <span className="text-text-secondary font-mono">固定值 (has)</span> — 该关系必须关联到特定值的实例</li>
                </ul>
              </div>
            </TabsContent>



            <TabsContent value="advanced" className="mt-4 space-y-5">
              <div className="flex items-center justify-between rounded-lg border border-border bg-bg-tertiary p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="isDeprecated" className="text-text-primary text-sm font-medium">
                    已废弃（Deprecated）
                  </Label>
                  <p className="text-xs text-text-muted">
                    owl:deprecated - 标记此类已废弃，不建议在新的建模中使用。
                  </p>
                </div>
                <Switch id="isDeprecated" checked={isDeprecated} onCheckedChange={setIsDeprecated} />
              </div>

              <Separator className="bg-border" />

              {/* 类互斥（DisjointWith） */}
              <div className="space-y-2">
                <Label className="text-text-secondary text-sm font-medium">
                  类互斥（Disjoint With）
                </Label>
                <p className="text-xs text-text-muted">
                  owl:disjointWith — 声明此类与选中的类互不相交，不能有共同的实例。
                </p>
                <div className="max-h-32 overflow-y-auto rounded-lg border border-border bg-bg-tertiary p-2">
                  {availableClasses.length === 0 ? (
                    <p className="text-xs text-text-muted p-2">暂无其他类可选</p>
                  ) : (
                    availableClasses.map((c) => (
                      <label
                        key={c.id}
                        className="flex items-center gap-2 cursor-pointer rounded px-2 py-1.5 hover:bg-bg-hover"
                      >
                        <Checkbox
                          checked={disjointClassIds.includes(c.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setDisjointClassIds([...disjointClassIds, c.id])
                            } else {
                              setDisjointClassIds(disjointClassIds.filter((id) => id !== c.id))
                            }
                          }}
                        />
                        <span className="text-xs text-text-primary">{c.label || c.name}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <Separator className="bg-border" />

              {/* 类等价（EquivalentClass） */}
              <div className="space-y-2">
                <Label className="text-text-secondary text-sm font-medium">
                  类等价（Equivalent Class）
                </Label>
                <p className="text-xs text-text-muted">
                  owl:equivalentClass — 声明此类与选中的类等价，拥有完全相同的实例集合。
                </p>
                <div className="max-h-32 overflow-y-auto rounded-lg border border-border bg-bg-tertiary p-2">
                  {availableClasses.length === 0 ? (
                    <p className="text-xs text-text-muted p-2">暂无其他类可选</p>
                  ) : (
                    availableClasses.map((c) => (
                      <label
                        key={c.id}
                        className="flex items-center gap-2 cursor-pointer rounded px-2 py-1.5 hover:bg-bg-hover"
                      >
                        <Checkbox
                          checked={equivalentClassIds.includes(c.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setEquivalentClassIds([...equivalentClassIds, c.id])
                            } else {
                              setEquivalentClassIds(equivalentClassIds.filter((id) => id !== c.id))
                            }
                          }}
                        />
                        <span className="text-xs text-text-primary">{c.label || c.name}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <Separator className="bg-border" />

              {/* 键约束（HasKey） */}
              <div className="space-y-2">
                <Label className="text-text-secondary text-sm font-medium">
                  键约束（Has Key）
                </Label>
                <p className="text-xs text-text-muted">
                  owl:hasKey — 声明此类的实例由选中的属性组合唯一标识，类似数据库中的复合主键。
                </p>
                <div className="max-h-32 overflow-y-auto rounded-lg border border-border bg-bg-tertiary p-2">
                  {availableProperties.length === 0 ? (
                    <p className="text-xs text-text-muted p-2">暂无属性可选</p>
                  ) : (
                    availableProperties.map((p) => (
                      <label
                        key={p.id}
                        className="flex items-center gap-2 cursor-pointer rounded px-2 py-1.5 hover:bg-bg-hover"
                      >
                        <Checkbox
                          checked={hasKey.includes(p.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setHasKey([...hasKey, p.id])
                            } else {
                              setHasKey(hasKey.filter((id) => id !== p.id))
                            }
                          }}
                        />
                        <span className="text-xs text-text-primary">{p.name}</span>
                        <span className="text-xs text-text-muted ml-auto">{DATA_TYPE_LABELS[p.dataType]}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <Separator className="bg-border" />

              {/* 互斥并集（DisjointUnion） */}
              <div className="space-y-2">
                <Label className="text-text-secondary text-sm font-medium">
                  互斥并集（Disjoint Union）
                </Label>
                <p className="text-xs text-text-muted">
                  owl:disjointUnionOf — 声明此类是选中子类的互斥并集，即此类的每个实例恰好属于其中一个子类。
                </p>
                <div className="max-h-32 overflow-y-auto rounded-lg border border-border bg-bg-tertiary p-2">
                  {availableClasses.filter((c) => c.parentClassId === (editingClass?.id || '')).length === 0 ? (
                    <p className="text-xs text-text-muted p-2">暂无子类可选</p>
                  ) : (
                    availableClasses
                      .filter((c) => c.parentClassId === (editingClass?.id || ''))
                      .map((c) => (
                        <label
                          key={c.id}
                          className="flex items-center gap-2 cursor-pointer rounded px-2 py-1.5 hover:bg-bg-hover"
                        >
                          <Checkbox
                            checked={disjointUnionOf.includes(c.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setDisjointUnionOf([...disjointUnionOf, c.id])
                              } else {
                                setDisjointUnionOf(disjointUnionOf.filter((id) => id !== c.id))
                              }
                            }}
                          />
                          <span className="text-xs text-text-primary">{c.label || c.name}</span>
                        </label>
                      ))
                  )}
                </div>
              </div>

              <Separator className="bg-border" />

              <div className="space-y-2">
                <Label htmlFor="versionInfo" className="text-text-secondary">
                  版本信息（Version Info）
                </Label>
                <Input
                  id="versionInfo"
                  value={versionInfo}
                  onChange={(e) => setVersionInfo(e.target.value)}
                  placeholder="例如：1.0.0"
                  className="border-border bg-bg-tertiary text-text-primary font-mono text-sm"
                />
                <p className="text-xs text-text-muted">
                  owl:versionInfo - 类的版本号或版本描述。
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="seeAlso" className="text-text-secondary">
                  参见（See Also）
                </Label>
                <Input
                  id="seeAlso"
                  value={seeAlso}
                  onChange={(e) => setSeeAlso(e.target.value)}
                  placeholder="相关文档或参考链接"
                  className="border-border bg-bg-tertiary text-text-primary"
                />
                <p className="text-xs text-text-muted">
                  rdfs:seeAlso - 指向相关资源的引用链接。
                </p>
              </div>

              <Separator className="bg-border" />

              <div className="rounded-lg border border-border bg-bg-tertiary/50 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  OWL 标准参考
                </div>
                <ul className="space-y-1 text-xs text-text-muted">
                  <li>• <span className="text-text-secondary font-mono">rdfs:subClassOf</span> — 子类继承关系</li>
                  <li>• <span className="text-text-secondary font-mono">owl:equivalentClass</span> — 类等价关系</li>
                  <li>• <span className="text-text-secondary font-mono">owl:disjointWith</span> — 类不相交关系</li>
                  <li>• <span className="text-text-secondary font-mono">owl:disjointUnionOf</span> — 互斥并集</li>
                  <li>• <span className="text-text-secondary font-mono">owl:hasKey</span> — 键约束</li>
                  <li>• <span className="text-text-secondary font-mono">rdfs:label</span> — 人类可读标签</li>
                  <li>• <span className="text-text-secondary font-mono">rdfs:comment</span> — 描述注释</li>
                  <li>• <span className="text-text-secondary font-mono">owl:deprecated</span> — 废弃标记</li>
                </ul>
              </div>
            </TabsContent>
          </ScrollArea>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            className="bg-accent-purple hover:bg-accent-purple/90"
            onClick={handleSubmit}
            disabled={!name.trim() || !description.trim()}
          >
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
