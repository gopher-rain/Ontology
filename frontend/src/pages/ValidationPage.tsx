import { useEffect, useState, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Shield, AlertCircle, AlertTriangle, Info, ChevronRight, ChevronDown, Boxes, User, ArrowLeftRight, FileText, Loader2 } from 'lucide-react'

const BASE = "http://localhost:8090/api/v1"

interface Issue {
  level: string
  type: string
  category: string
  message: string
}

function IssueIcon({ level }: { level: string }) {
  switch (level) {
    case 'error': return <AlertCircle className="h-4 w-4 text-accent-red shrink-0" />
    case 'warning': return <AlertTriangle className="h-4 w-4 text-accent-yellow shrink-0" />
    default: return <Info className="h-4 w-4 text-accent-blue shrink-0" />
  }
}

const TYPE_LABELS: Record<string, string> = {
  unsatisfiable: '不可满足类',
  orphan: '孤立类',
  equivalent: '等价类',
  disjoint: '互斥冲突',
  dangling: '断裂引用',
  required: '必填缺失',
  'enum': '枚举超范围',
  range: '数值越界',
  no_endpoint: '无端点',
  no_binding: '无绑定',
  no_instance: '无实例',
  link: '关联有效性',
}

export default function ValidationPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)
  const validationTrigger = useOntologyStore((s) => s.validationTrigger)
  const reasoningReasoner = useOntologyStore((s) => s.reasoningReasoner)

  useEffect(() => { if (id) selectOntologyFromApi(id) }, [id, selectOntologyFromApi])

  const [issues, setIssues] = useState<Issue[]>([])
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [validating, setValidating] = useState(false)
  const [selectedIssue, setSelectedIssue] = useState<number | null>(null)
  const [healthScore, setHealthScore] = useState(0)
  const [errorCount, setErrorCount] = useState(0)
  const [warningCount, setWarningCount] = useState(0)
  const [infoCount, setInfoCount] = useState(0)
  const lastTrigger = useRef(validationTrigger)

  useEffect(() => {
    if (validationTrigger === 0) return
    if (lastTrigger.current >= validationTrigger) return
    lastTrigger.current = validationTrigger
    if (!id) return

    setValidating(true)
    setSelectedIssue(null)
    fetch(`${BASE}/validation/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ontology_id: id, reasoner: reasoningReasoner }),
    })
      .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json() })
      .then(data => {
        setIssues(data.issues || [])
        setHealthScore(data.healthScore ?? 100)
        setErrorCount(data.errors || 0)
        setWarningCount(data.warnings || 0)
        setInfoCount(data.infos || 0)
      })
      .catch(() => setIssues([]))
      .finally(() => setValidating(false))
  }, [validationTrigger, id, reasoningReasoner])

  const allIssues = issues

  const allCategories = ['类', '实例', '关系', '属性', '不可满足类', '等价类', '互斥冲突']

  const categoryGroups = allCategories.reduce((acc: Record<string, Issue[]>, cat: string) => {
    acc[cat] = allIssues.filter(i => i.category === cat)
    return acc
  }, {} as Record<string, Issue[]>)

  const categoryIcons: Record<string, React.ComponentType<any>> = {
    '类': Boxes,
    '实例': User,
    '关系': ArrowLeftRight,
    '属性': FileText,
    '不可满足类': Shield,
    '等价类': Shield,
    '互斥冲突': Shield,
  }

  return (
    <div className="flex h-full">
      {validationTrigger === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-[520px] text-[12px] text-text-secondary leading-relaxed space-y-4 p-8">
            <h2 className="text-base font-semibold text-text-primary text-center mb-2">本体卫士</h2>
            <p><span className="text-text-primary font-medium">Schema 结构校验</span> — 检查类的孤立性、引用完整性、关系端点与属性绑定的有效性。</p>
            <p><span className="text-text-primary font-medium">Data 数据校验</span> — 检查实例属性值是否满足必填、枚举、范围、长度、正则等约束。</p>
            <p><span className="text-text-primary font-medium">DL 推理校验</span> — 使用 HermiT 推理引擎检测不可满足类、等价类、互斥冲突等逻辑问题。</p>
            <p>校验结果分为<span className="text-accent-red font-medium">错误</span>（必须修复）、<span className="text-accent-yellow font-medium">警告</span>（建议关注）、<span className="text-accent-blue font-medium">提示</span>（仅供参考）三级，并提供修复建议。</p>
            <p className="text-[11px] text-text-muted">健康度 = 100 - 错误率×100 - 警告率×40 - 提示率×10</p>
          </div>
        </div>
      ) : (
      <>
      {/* 左侧：问题列表 */}
      <div className="w-[340px] shrink-0 border-r border-border bg-bg-secondary flex flex-col min-h-0">
        <div className="px-3 py-2 border-b border-border">
          <div className="flex items-center justify-between">
            <span>
              <span className="text-[11px] font-semibold text-text-primary">问题清单</span>
              <span className="text-[10px] text-text-muted ml-2">({allIssues.length})</span>
            </span>
            {validating && (
              <span className="flex items-center gap-1 text-[10px] text-accent-purple">
                <Loader2 className="h-3 w-3 animate-spin" />
                校验中...
              </span>
            )}
          </div>
        </div>
        <ScrollArea className="flex-1 overflow-hidden">
          {validating ? (
            <div className="flex flex-col items-center py-10">
              <Loader2 className="h-8 w-8 text-accent-purple animate-spin mb-2" />
              <p className="text-[11px] text-text-muted">校验中，请稍候...</p>
            </div>
          ) : allIssues.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-text-muted">
              <Shield className="h-8 w-8 text-accent-green mb-2" />
              <p className="text-[11px] text-accent-green">本体健康，无问题</p>
            </div>
          ) : (
            <div className="p-1 space-y-2">
              {[
                { level: 'error', label: '错误', color: 'text-accent-red', bg: 'bg-accent-red/10', border: 'border-accent-red/20' },
                { level: 'warning', label: '警告', color: 'text-accent-yellow', bg: 'bg-accent-yellow/10', border: 'border-accent-yellow/20' },
                { level: 'info', label: '提示', color: 'text-accent-blue', bg: 'bg-accent-blue/10', border: 'border-accent-blue/20' },
              ].map(({ level, label, color, bg, border }) => {
                const groupIssues = allIssues.filter(i => i.level === level)
                if (groupIssues.length === 0) return null
                return (
                  <div key={level}>
                    <button
                      onClick={() => setCollapsed(prev => { const next = new Set(prev); if (next.has(level)) next.delete(level); else next.add(level); return next })}
                      className="flex items-center gap-2 px-2 py-1 w-full text-left hover:bg-bg-hover rounded"
                    >
                      <IssueIcon level={level} />
                      <span className="text-[11px] font-semibold text-text-primary">{label}</span>
                      <Badge variant="outline" className={`text-[9px] ${bg} ${border} ${color}`}>{groupIssues.length}</Badge>
                      <span className="flex-1" />
                      {collapsed.has(level) ? <ChevronRight className="h-3 w-3 text-text-muted shrink-0" /> : <ChevronDown className="h-3 w-3 text-text-muted shrink-0" />}
                    </button>
                    {!collapsed.has(level) && groupIssues.map((issue, i) => {
                      const idx = allIssues.indexOf(issue)
                      const isSelected = selectedIssue === idx
                      return (
                      <div key={i}>
                        <div
                          onClick={() => setSelectedIssue(isSelected ? null : idx)}
                          className={`flex items-start gap-2 rounded px-2 py-1.5 ml-2 cursor-pointer transition-colors ${isSelected ? 'bg-accent-blue/10' : 'hover:bg-bg-hover'}`}>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-text-muted">{issue.category}</span>
                              <span className="text-[10px] text-text-muted">· {TYPE_LABELS[issue.type] || issue.type}</span>
                            </div>
                            <p className="text-[11px] text-text-primary mt-0.5 leading-relaxed">{issue.message}</p>
                          </div>
                        </div>
                      </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea>
      </div>

      {/* 右侧：仪表盘 */}
      <div className="flex-1 overflow-auto p-4">
        {validating ? (
          <div className="flex flex-col items-center justify-center h-full">
            <Loader2 className="h-10 w-10 text-accent-purple animate-spin mb-3" />
            <p className="text-[12px] text-text-muted">校验中，请稍候...</p>
          </div>
        ) : (
        <div className="space-y-4">
          {/* 统计 */}
          <div className="grid grid-cols-4 gap-3">
            <Card className="bg-bg-secondary border-border">
              <CardContent className="p-3 text-center">
                <div className="text-lg font-bold text-accent-green">{healthScore}</div>
                <div className="text-[10px] text-text-muted">健康度</div>
              </CardContent>
            </Card>
            <Card className="bg-bg-secondary border-border">
              <CardContent className="p-3 text-center">
                <div className="text-lg font-bold text-accent-red">{errorCount}</div>
                <div className="text-[10px] text-text-muted">错误</div>
              </CardContent>
            </Card>
            <Card className="bg-bg-secondary border-border">
              <CardContent className="p-3 text-center">
                <div className="text-lg font-bold text-accent-yellow">{warningCount}</div>
                <div className="text-[10px] text-text-muted">警告</div>
              </CardContent>
            </Card>
            <Card className="bg-bg-secondary border-border">
              <CardContent className="p-3 text-center">
                <div className="text-lg font-bold text-accent-blue">{infoCount}</div>
                <div className="text-[10px] text-text-muted">提示</div>
              </CardContent>
            </Card>
          </div>

          {/* 按分类分布 */}
          <Card className="bg-bg-secondary border-border">
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                {Object.entries(categoryGroups).map(([cat, items]) => {
                    const Icon = categoryIcons[cat] || Boxes
                    return (
                      <div key={cat} className="rounded-lg border border-border p-3">
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-accent-purple" />
                          <span className="text-[11px] font-semibold text-text-primary">{cat}</span>
                          <Badge variant="outline" className="border-border bg-bg-tertiary text-[9px] text-text-muted ml-auto">{items.length}</Badge>
                        </div>
                        <div className="mt-2 space-y-0.5">
                          {items.filter(i => i.level === 'error').length > 0 && (
                            <div className="text-[10px] text-accent-red">{items.filter(i => i.level === 'error').length} 个错误</div>
                          )}
                          {items.filter(i => i.level === 'warning').length > 0 && (
                            <div className="text-[10px] text-accent-yellow">{items.filter(i => i.level === 'warning').length} 个警告</div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          {/* 问题详情 */}
          {selectedIssue !== null && allIssues[selectedIssue] && (() => {
            const issue = allIssues[selectedIssue]
            const fixes: Record<string, string> = {
              unsatisfiable: '检查该类的定义是否存在逻辑矛盾，如互斥的父类或矛盾的约束',
              orphan: '考虑为该类添加父类、子类，或创建实例使其融入本体',
              equivalent: '如果两个类确实等价，可合并为一个类；否则检查定义是否有误',
              disjoint: '检查是否有实例同时属于两个互斥类，修正实例分类或调整互斥定义',
              dangling: '补充缺失的引用目标，或删除无效的引用',
              required: '为该实例填写必填属性值',
              'enum': '将属性值修改为枚举范围内的值',
              range: '将属性值调整到允许的范围内',
              no_endpoint: '为关系添加至少一个端点定义',
              no_binding: '为属性绑定到至少一个类',
              no_instance: '创建该类的实例，或如果该类是抽象基类可忽略',
              link: '检查关系目标实例是否已被删除',
            }
            return (
              <Card className="bg-bg-secondary border-border">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <IssueIcon level={issue.level} />
                    <span className="text-sm font-semibold text-text-primary">{TYPE_LABELS[issue.type] || issue.type}</span>
                    <Badge variant="outline" className={`text-[9px] ${issue.level === 'error' ? 'bg-accent-red/10 border-accent-red/20 text-accent-red' : issue.level === 'warning' ? 'bg-accent-yellow/10 border-accent-yellow/20 text-accent-yellow' : 'bg-accent-blue/10 border-accent-blue/20 text-accent-blue'}`}>
                      {issue.level === 'error' ? '错误' : issue.level === 'warning' ? '警告' : '提示'}
                    </Badge>
                    <Badge variant="outline" className="border-border bg-bg-tertiary text-[9px] text-text-muted">{issue.category}</Badge>
                  </div>
                  <p className="text-[13px] text-text-primary leading-relaxed">{issue.message}</p>
                  {fixes[issue.type] && (
                    <div className="rounded-lg border border-accent-blue/20 bg-accent-blue/5 p-3">
                      <div className="text-[10px] text-accent-blue mb-1">修复建议</div>
                      <p className="text-[11px] text-text-secondary">{fixes[issue.type]}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })()}
        </div>
        )}
      </div>
      </>
      )}
    </div>
  )
}