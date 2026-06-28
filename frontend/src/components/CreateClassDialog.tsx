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
import type { DataType } from '@/types'
import { Plus, Info, Settings, ListPlus, Trash2 } from 'lucide-react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  classId?: string | null
}

export function CreateClassDialog({ open, onOpenChange, classId }: Props) {
  const { id } = useParams<{ id: string }>()
  const classes = useOntologyStore((s) => s.classes)
  const addClass = useOntologyStore((s) => s.addClass)
  const updateClass = useOntologyStore((s) => s.updateClass)
  const addProperty = useOntologyStore((s) => s.addProperty)
  const storeProperties = useOntologyStore((s) => s.properties)

  const isEditMode = !!classId
  const editingClass = classId ? classes.find((c) => c.id === classId) : undefined

  const [name, setName] = useState('')
  const [label, setLabel] = useState('')
  const [description, setDescription] = useState('')
  const [icon, setIcon] = useState('Box')
  const [iconColor, setIconColor] = useState('#a78bfa')
  const [parentClassId, setParentClassId] = useState('')
  const [isAbstract, setIsAbstract] = useState(false)
  const [isDeprecated, setIsDeprecated] = useState(false)
  const [borderStyle, setBorderStyle] = useState<'solid' | 'dashed'>('solid')
  const [versionInfo, setVersionInfo] = useState('')
  const [seeAlso, setSeeAlso] = useState('')

  // 属性相关状态
  interface TempProperty {
    key: string
    name: string
    description: string
    dataType: string
    required: boolean
    defaultValue: string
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
    }])
  }

  const updateTempProperty = (key: string, updates: Partial<TempProperty>) => {
    setTempProperties(tempProperties.map((p) => (p.key === key ? { ...p, ...updates } : p)))
  }

  const removeTempProperty = (key: string) => {
    setTempProperties(tempProperties.filter((p) => p.key !== key))
  }

  useEffect(() => {
    if (editingClass) {
      setName(editingClass.name)
      setLabel(editingClass.label || '')
      setDescription(editingClass.description)
      setIcon(editingClass.icon)
      setIconColor(editingClass.iconColor)
      setParentClassId(editingClass.parentClassId || '')
      setIsAbstract(editingClass.isAbstract)
      setIsDeprecated(editingClass.isDeprecated)
      setBorderStyle(editingClass.borderStyle || 'solid')
      setVersionInfo(editingClass.versionInfo || '')
      setSeeAlso(editingClass.seeAlso || '')
      setTempProperties([])
    }
  }, [editingClass])

  const handleSubmit = () => {
    if (!name.trim() || !description.trim() || !id) return

    if (isEditMode && classId) {
      const newPropIds = tempProperties.map((p) =>
        addProperty({
          ontologyId: id,
          classId,
          name: p.name.trim(),
          description: p.description.trim(),
          dataType: p.dataType as any,
          required: p.required,
          defaultValue: p.defaultValue.trim() || undefined,
        })
      )
      const existingPropIds = editingClass?.properties || []
      updateClass(classId, {
        name: name.trim(),
        label: label.trim() || undefined,
        description: description.trim(),
        icon: icon || 'Box',
        iconColor,
        parentClassId: parentClassId || undefined,
        isAbstract,
        isDeprecated,
        borderStyle,
        versionInfo: versionInfo.trim() || undefined,
        seeAlso: seeAlso.trim() || undefined,
        properties: [...existingPropIds, ...newPropIds],
      })
    } else {
      const classId2 = `${id}-class-${Date.now()}`
      const newPropIds = tempProperties.map((p) =>
        addProperty({
          ontologyId: id,
          classId: classId2,
          name: p.name.trim(),
          description: p.description.trim(),
          dataType: p.dataType as any,
          required: p.required,
          defaultValue: p.defaultValue.trim() || undefined,
        })
      )
      addClass({
        ontologyId: id,
        name: name.trim(),
        label: label.trim() || undefined,
        description: description.trim(),
        icon: icon || 'Box',
        iconColor,
        properties: newPropIds,
        parentClassId: parentClassId || undefined,
        isAbstract,
        isDeprecated,
        borderStyle,
        versionInfo: versionInfo.trim() || undefined,
        seeAlso: seeAlso.trim() || undefined,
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
    setTempProperties([])
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) resetForm()
    onOpenChange(open)
  }

  // 阻止点击外部时关闭弹窗，允许用户在不选择父类的情况下继续操作
  const availableClasses = classes.filter((c) => c.name !== name.trim())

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
          <TabsList className="grid w-full grid-cols-3 bg-bg-tertiary">
            <TabsTrigger value="basic" className="gap-1.5 text-xs">
              <Info className="h-3.5 w-3.5" />
              基本信息
            </TabsTrigger>
            <TabsTrigger value="properties" className="gap-1.5 text-xs">
              <ListPlus className="h-3.5 w-3.5" />
              属性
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
                      <th className="px-3 py-2 text-center font-medium text-text-muted w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* 已有属性行 */}
                    {tempProperties.map((p) => (
                      <tr key={p.key} className="border-b border-border last:border-0">
                        <td className="px-3 py-1.5">
                          <Input
                            value={p.name}
                            onChange={(e) => updateTempProperty(p.key, { name: e.target.value })}
                            className="h-7 border-0 bg-transparent text-text-primary font-mono text-xs px-0 focus-visible:ring-0"
                            placeholder="属性名"
                          />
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

            <TabsContent value="advanced" className="mt-4 space-y-5">
              <div className="flex items-center justify-between rounded-lg border border-border bg-bg-tertiary p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="isAbstract" className="text-text-primary text-sm font-medium">
                    抽象类（Abstract）
                  </Label>
                  <p className="text-xs text-text-muted">
                    标记为抽象的类不能直接创建实例，只能被子类继承。
                  </p>
                </div>
                <Switch id="isAbstract" checked={isAbstract} onCheckedChange={setIsAbstract} />
              </div>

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
