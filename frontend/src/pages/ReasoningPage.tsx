import { useState, useCallback, useMemo, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { getIconComponentByName } from '@/lib/icon-utils'
import {
  Brain, Loader2, AlertCircle, AlertTriangle, ArrowRight,
  GitBranch, Link2, User, Search, Zap, Info, Shield,
  Target, Route, Sparkles, Play, CheckCircle2, Heart, Hash,
  Filter, ChevronRight, ChevronDown, X, Box
} from 'lucide-react'

const BASE = "http://localhost:8000/api/v1"

// ====== Types ======

interface Summary {
  classes: number; objectProperties: number; dataProperties: number; individuals: number
  inferredSubclasses: number; inferredTypes: number; inheritanceChains: number
  inheritedProperties: number; implicitRelationships: number
  issues: number; errors: number; warnings: number; healthScore: number
}

interface ReasoningResult {
  engine: string; summary: Summary
  classHierarchy: Array<{ iri: string; label: string; superClasses: string[]; depth: number }>
  inferredSubclasses: Array<{ child: string; childIri: string; parent: string; parentIri: string }>
  individualInferences: Array<{ name: string; iri: string; typeCount: number; types: Array<{ iri: string; label: string }>; directTypes: Array<{ iri: string; label: string }>; inferredTypes: Array<{ iri: string; label: string }> }>
  inheritanceChains: Array<{ from: string; chain: string[]; chainIris: string[] }>
  inheritedProperties: Array<{ class: string; classIri: string; inherited: Array<{ name: string; from: string; type: string }> }>
  implicitRelationships: Array<{ source: string; via: string; mid: string; via2: string; target: string }>
  objPropList?: Array<{ iri: string; name: string }>
  issues: Array<{ level: string; type: string; class?: string; message: string }>
}

interface IndividualResult {
  name: string; iri: string
  directTypes: Array<{ iri: string; label: string }>
  inferredTypes: Array<{ iri: string; label: string; chain?: Array<{ type: string; explain: string }> }>
  typeChain: Array<{ iri: string; label: string; depth: number }>
  inheritedProperties: Array<{ name: string; from: string; type: string }>
  objectRelations: Array<{ relation: string; relationIri: string; target: string; targetIri: string }>
  implicitConstraints: string[]
  propertyValues?: Array<{ name: string; value: string; inherited?: boolean }>
  constraintIssues?: Array<{ type: string; property: string; message: string }>
  completeness?: { filled: number; total: number; percent: number }
  disjointIssues?: Array<{ class1: string; class2: string; message: string }>
  transitiveRelations?: Array<{ via: string; then: string; mid: string; source?: string; target?: string; midInstance?: string; finalInstance?: string; sourceInstance?: string }>
  cardinalityIssues?: Array<{ property: string; type: string; message: string }>
  inverseRelations?: Array<{ relation: string; inverse: string; target: string; message: string }>
}

interface PathResult {
  paths: Array<{ length: number; nodes: Array<{ iri: string; label: string; type: string; classLabel?: string }>; edges: Array<{ relation: string; relationIri: string; direction: string }> }>
}

interface ClassResult {
  iri: string; label: string; description?: string
  equivalentClasses: Array<{ iri: string; label: string }>
  disjointClasses: Array<{ iri: string; label: string }>
  directInstances: Array<{ iri: string; label: string }>
  inferredInstances: Array<{ iri: string; label: string }>
  impact: Record<string, number>
  ownProperties: Array<{ name: string; iri: string; type: string; direction?: string; inherited?: boolean; ranges: string[] }>
  propertyHierarchy?: {
    subProperties: Array<{ parent: string; child: string }>
    equivalentProperties: Array<{ prop1: string; prop2: string }>
    inverse: Array<{ prop: string; inverse: string }>
    chains: Array<{ via: string; then: string; mid: string; source?: string; target?: string }>
  }
  propertyConstraints?: Array<{ property: string; iri: string; domains: string[]; ranges: string[]; type?: string; constraints?: string[] }>
}

interface HypoResult {
  consistent: boolean; conflicts: string[]; newInferences: string[]; explanation: string
}

// ====== Sub-components ======

function HealthBar({ score }: { score: number }) {
  const color = score >= 80 ? 'bg-accent-green' : score >= 50 ? 'bg-accent-yellow' : 'bg-accent-red'
  return (
    <div className="flex items-center gap-2">
      <Heart className="h-3.5 w-3.5 text-text-muted" />
      <div className="h-2 w-28 rounded-full bg-bg-hover overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-mono text-text-primary">{score}/100</span>
    </div>
  )
}

function StatBadge({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-1.5 rounded border border-border bg-bg-secondary px-2.5 py-1">
      <span className={`text-[11px] font-semibold ${color}`}>{value}</span>
      <span className="text-[10px] text-text-muted">{label}</span>
    </div>
  )
}

function IssueBadge({ level }: { level: string }) {
  const cls = level === 'error' ? 'border-accent-red/30 bg-accent-red/10 text-accent-red' : 'border-accent-yellow/30 bg-accent-yellow/10 text-accent-yellow'
  return <Badge variant="outline" className={`text-[9px] ${cls}`}>{level === 'error' ? '错误' : '警告'}</Badge>
}

// ====== Main Page ======

export default function ReasoningPage() {
  const { id } = useParams<{ id: string }>()
  const [mainTab, setMainTab] = useState('diagnosis')
  const reasoner = useOntologyStore((s) => s.reasoningReasoner)
  const reasoningTrigger = useOntologyStore((s) => s.reasoningTrigger)
  const setReasoningRunning = useOntologyStore((s) => s.setReasoningRunning)
  const reasoningRunning = useOntologyStore((s) => s.reasoningRunning)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ReasoningResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  // 确保本体数据已加载
  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)
  useEffect(() => { if (id) selectOntologyFromApi(id) }, [id, selectOntologyFromApi])

  // Tab 1: 诊断
  const [selectedIssue, setSelectedIssue] = useState<number | null>(null)

  // Tab 2: 类推理
  const [classSearch, setClassSearch] = useState('')
  const [collapsedClasses, setCollapsedClasses] = useState<Set<string>>(new Set())
  const [selectedClass, setSelectedClass] = useState<string | null>(null)
  const [classResult, setClassResult] = useState<ClassResult | null>(null)
  const [classLoading, setClassLoading] = useState(false)

  // Tab 3: 实例推理
  const [instClassId, setInstClassId] = useState<string>('')
  const [instSearch, setInstSearch] = useState('')
  const [selectedInst, setSelectedInst] = useState<string | null>(null)
  const [instResult, setInstResult] = useState<IndividualResult | null>(null)
  const [instLoading, setInstLoading] = useState(false)

  // Tab 4: 交互探索
  const [pathMode, setPathMode] = useState<'individual' | 'class' | 'class-instance' | 'instance-class'>('individual')
  const [pathStart, setPathStart] = useState('')
  const [pathEnd, setPathEnd] = useState('')
  const [pathResult, setPathResult] = useState<PathResult | null>(null)
  const [pathLoading, setPathLoading] = useState(false)
  const [hypoSource, setHypoSource] = useState('')
  const [hypoRelation, setHypoRelation] = useState('')
  const [hypoTarget, setHypoTarget] = useState('')
  const [hypoResult, setHypoResult] = useState<HypoResult | null>(null)
  const [hypoLoading, setHypoLoading] = useState(false)

  // 规则推理
  const [ruleResults, setRuleResults] = useState<Array<{
    ruleId: string; ruleName: string; description: string; hitCount: number; totalChecked: number
    hitInstances: Array<{ iri: string; name: string; typeName: string }>
    conclusions: string[]; conditions: Array<{ propName: string; operator: string; value: string }>
    relationConditions: Array<{ relationId: string; relationName?: string }>
  }> | null>(null)
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null)
  const [ruleLoading, setRuleLoading] = useState(false)

  // 本体 store 数据（需在 API 调用之前声明，确保 useCallback 可用）
  const classesFromStore = useOntologyStore((s) => s.classes)
  const instancesFromStore = useOntologyStore((s) => s.instances)

  // ====== API Calls ======

  useEffect(() => { if (id && reasoningTrigger > 0) { setReasoningRunning(true); handleRun() } }, [reasoningTrigger])
  useEffect(() => { if (!reasoningRunning) { setResult(null); setError(null) } }, [reasoningRunning])

  const handleRun = useCallback(async () => {
    if (!id) return
    setLoading(true); setError(null)
    try {
      const res = await fetch(`${BASE}/reasoning/run`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ontology_id: id, reasoner }) })
      if (!res.ok) throw new Error(await res.text())
      setResult(await res.json())
    } catch (err: any) { setError(err.message || '推理失败') }
    finally { setLoading(false) }
  }, [id, reasoner])

  const handleClassAnalysis = useCallback(async (classId: string) => {
    if (!id) return
    setSelectedClass(classId); setClassLoading(true)
    try {
      // 用 classId 做 sanitize（与后端 _sanitize 一致）
      const classIri = 'http://ontology.local/ns#' + classId.replace(/[^a-zA-Z0-9]/g, '_')
      const res = await fetch(`${BASE}/reasoning/class`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ontology_id: id, class_iri: classIri, reasoner }) })
      if (!res.ok) throw new Error(await res.text())
      setClassResult(await res.json())
    } catch { setClassResult(null) }
    finally { setClassLoading(false) }
  }, [id, reasoner])

  const handleInstAnalysis = useCallback(async (instId: string, instName: string) => {
    if (!id) return
    setSelectedInst(instId); setInstLoading(true)
    try {
      const res = await fetch(`${BASE}/reasoning/individual`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ontology_id: id, individual_iri: instName, reasoner }) })
      if (!res.ok) throw new Error(await res.text())
      setInstResult(await res.json())
    } catch { setInstResult(null) }
    finally { setInstLoading(false) }
  }, [id, reasoner])

  const handlePathSearch = useCallback(async () => {
    if (!id || !pathStart || !pathEnd) return
    setPathLoading(true); setPathResult(null)
    try {
      const res = await fetch(`${BASE}/reasoning/path`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ontology_id: id, start_iri: pathStart, end_iri: pathEnd, mode: pathMode, reasoner }) })
      if (!res.ok) throw new Error(await res.text())
      setPathResult(await res.json())
    } catch { setPathResult(null) }
    finally { setPathLoading(false) }
  }, [id, pathStart, pathEnd, pathMode, reasoner])

  const handleHypo = useCallback(async () => {
    if (!id || !hypoSource || !hypoRelation || !hypoTarget) return
    setHypoLoading(true); setHypoResult(null)
    try {
      const res = await fetch(`${BASE}/reasoning/hypothetical`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ontology_id: id, source_iri: hypoSource, relation_iri: hypoRelation, target_iri: hypoTarget, reasoner }) })
      if (!res.ok) throw new Error(await res.text())
      setHypoResult(await res.json())
    } catch { setHypoResult(null) }
    finally { setHypoLoading(false) }
  }, [id, hypoSource, hypoRelation, hypoTarget, reasoner])

  const handleRuleEval = useCallback(async () => {
    if (!id) return
    setRuleLoading(true); setRuleResults(null); setSelectedRuleId(null)
    try {
      const res = await fetch(`${BASE}/reasoning/inference-rules/evaluate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ontology_id: id, reasoner }) })
      if (!res.ok) throw new Error(await res.text())
      setRuleResults(await res.json())
    } catch { setRuleResults(null) }
    finally { setRuleLoading(false) }
  }, [id, reasoner])

  // 切换到规则推理 Tab 时自动加载
  useEffect(() => {
    if (mainTab === 'rules' && !ruleResults && !ruleLoading) {
      handleRuleEval()
    }
  }, [mainTab, ruleResults, ruleLoading, handleRuleEval])

  // ====== Derived Data ======

  const instanceList = useMemo(() => result?.individualInferences || [], [result])
  const classHierarchy = useMemo(() => result?.classHierarchy || [], [result])
  const objPropList = useMemo(() => result?.objPropList || [], [result])

  // 类路径选项
  const classPathOptions = useMemo(() => {
    return classHierarchy.map((c: any) => ({ value: c.iri, label: c.label }))
  }, [classHierarchy])

  // 实例选项
  const instanceOptions = useMemo(() => {
    return instanceList.map((inst: any) => ({
      value: inst.iri,
      label: inst.name,
    }))
  }, [instanceList])

  const classTree = useMemo(() => {
    const filtered = classSearch.trim()
      ? classesFromStore.filter((c) => c.name.toLowerCase().includes(classSearch.toLowerCase()) || (c.label && c.label.toLowerCase().includes(classSearch.toLowerCase())))
      : classesFromStore
    const roots = filtered.filter((c) => !c.parentClassId)
    const children = filtered.filter((c) => c.parentClassId)
    const build = (parent: any): any => ({ ...parent, children: children.filter((c: any) => c.parentClassId === parent.id).map(build) })
    return roots.map(build)
  }, [classesFromStore, classSearch])

  // 每个类的实例计数（用 store 实例数据，直接用 classId 匹配）
  const instCountByClass = useMemo(() => {
    const count: Record<string, number> = {}
    instancesFromStore.forEach((inst) => {
      count[inst.classId] = (count[inst.classId] || 0) + 1
    })
    return count
  }, [instancesFromStore])

  const getInstCount = (classId: string): number => {
    return instCountByClass[classId] || 0
  }

  const filteredInstances = useMemo(() => {
    let list = instancesFromStore
    if (instClassId) list = list.filter((inst) => inst.classId === instClassId)
    if (instSearch.trim()) {
      const q = instSearch.toLowerCase()
      list = list.filter((inst) => inst.name.toLowerCase().includes(q))
    }
    return list
  }, [instancesFromStore, instClassId, instSearch])

  const renderClassTree = useCallback((nodes: any[], depth: number = 0): React.ReactNode[] => {
    return nodes.flatMap((cls) => {
      const IconComp = getIconComponentByName(cls.icon) || Box
      const isSelected = selectedClass === cls.id
      const hasChildren = cls.children && cls.children.length > 0
      const isCollapsed = collapsedClasses.has(cls.id)
      const row = (
        <button key={cls.id} onClick={() => handleClassAnalysis(cls.id)}
          className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] transition-colors ${isSelected ? 'bg-accent-purple/15 text-accent-purple' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}>
          {hasChildren ? (
            <span onClick={(e) => { e.stopPropagation(); setCollapsedClasses((prev) => { const next = new Set(prev); if (next.has(cls.id)) next.delete(cls.id); else next.add(cls.id); return next }) }} className="rounded p-0.5 text-text-muted hover:text-text-secondary shrink-0">
              {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </span>
          ) : <div className="w-4 shrink-0" />}
          <div className={`flex h-5 w-5 items-center justify-center rounded text-[10px] shrink-0 ${isSelected ? 'bg-accent-purple/20' : 'bg-bg-tertiary'}`}>
            <IconComp className="h-3 w-3" style={{ color: cls.iconColor }} />
          </div>
          <span className="flex-1 text-left truncate">{cls.label || cls.name}</span>
        </button>
      )
      const result = [row]
      if (hasChildren && !isCollapsed) result.push(...renderClassTree(cls.children, depth + 1))
      return result
    })
  }, [selectedClass, collapsedClasses, handleClassAnalysis])

  const renderInstClassTree = useCallback((nodes: any[], depth: number = 0): React.ReactNode[] => {
    return nodes.flatMap((cls) => {
      const IconComp = getIconComponentByName(cls.icon) || Box
      const isSelected = instClassId === cls.id
      const hasChildren = cls.children && cls.children.length > 0
      const isCollapsed = collapsedClasses.has(cls.id)
      const count = getInstCount(cls.id)
      const row = (
        <button key={cls.id} onClick={() => { setInstClassId(cls.id); setSelectedInst(null); setInstResult(null) }}
          className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] transition-colors ${isSelected ? 'bg-accent-blue/15 text-accent-blue' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}>
          {hasChildren ? (
            <span onClick={(e) => { e.stopPropagation(); setCollapsedClasses((prev) => { const next = new Set(prev); if (next.has(cls.id)) next.delete(cls.id); else next.add(cls.id); return next }) }} className="rounded p-0.5 text-text-muted hover:text-text-secondary shrink-0">
              {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </span>
          ) : <div className="w-4 shrink-0" />}
          <div className={`flex h-5 w-5 items-center justify-center rounded text-[10px] shrink-0 ${isSelected ? 'bg-accent-blue/20' : 'bg-bg-tertiary'}`}>
            <IconComp className="h-3 w-3" style={{ color: cls.iconColor }} />
          </div>
          <span className="flex-1 text-left truncate">{cls.label || cls.name}</span>
          {count > 0 && <Badge variant="outline" className="border-border bg-bg-tertiary text-[9px] text-text-muted">{count}</Badge>}
        </button>
      )
      const result = [row]
      if (hasChildren && !isCollapsed) result.push(...renderInstClassTree(cls.children, depth + 1))
      return result
    })
  }, [instClassId, collapsedClasses, getInstCount])

  // ====== Layout ======

  return (
    <div className="flex h-full flex-col bg-bg-primary">
      {/* 状态栏 */}
      {result && (
        <div className="border-b border-border bg-bg-secondary px-3 py-1.5">
          <div className="grid grid-cols-6 gap-3">
            <div className="flex items-center gap-3 rounded-lg border border-border bg-bg-tertiary px-4 py-2.5">
              <Heart className="h-4 w-4 text-accent-green" />
              <div>
                <div className="flex items-baseline gap-1">
                  <span className="text-base font-semibold text-accent-green">{result.summary.healthScore}</span>
                  <span className="text-[11px] text-text-muted">/100</span>
                </div>
                <span className="text-[10px] text-text-muted">健康度</span>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-bg-tertiary px-4 py-2.5 text-center">
              <div className="text-base font-semibold text-accent-purple">{result.summary.classes}</div>
              <span className="text-[10px] text-text-muted">类</span>
            </div>
            <div className="rounded-lg border border-border bg-bg-tertiary px-4 py-2.5 text-center">
              <div className="text-base font-semibold text-accent-blue">{result.summary.individuals}</div>
              <span className="text-[10px] text-text-muted">实例</span>
            </div>
            <div className="rounded-lg border border-border bg-bg-tertiary px-4 py-2.5 text-center">
              <div className="text-base font-semibold text-accent-green">{result.summary.objectProperties}</div>
              <span className="text-[10px] text-text-muted">属性</span>
            </div>
            <div className="rounded-lg border border-border bg-bg-tertiary px-4 py-2.5 text-center">
              <div className="text-base font-semibold text-accent-red">{result.summary.errors}</div>
              <span className="text-[10px] text-text-muted">错误</span>
            </div>
            <div className="rounded-lg border border-border bg-bg-tertiary px-4 py-2.5 text-center">
              <div className="text-base font-semibold text-accent-yellow">{result.summary.warnings}</div>
              <span className="text-[10px] text-text-muted">警告</span>
            </div>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="mx-3 mt-3 flex items-start gap-2 rounded border border-accent-red/30 bg-accent-red/10 p-3">
          <AlertCircle className="h-4 w-4 text-accent-red shrink-0 mt-0.5" />
          <pre className="text-[11px] text-accent-red whitespace-pre-wrap font-mono">{error}</pre>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex flex-col items-center justify-center flex-1">
          <Loader2 className="h-10 w-10 text-accent-purple animate-spin mb-4" />
          <p className="text-[13px] text-text-primary font-medium">引擎启动中</p>
          <p className="text-[11px] text-text-muted mt-1">正在加载本体并执行 DL 推理...</p>
        </div>
      )}

      {/* 概览 */}
      {!result && !loading && !error && (
        <div className="flex flex-1 overflow-auto items-center">
          <div className="flex-1 max-w-[720px] mx-auto px-8 py-12">
            <div className="flex items-start gap-6 mb-10">
              <div className="relative shrink-0">
                <div className="absolute inset-0 rounded-2xl bg-accent-purple/10 blur-xl" />
                <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-bg-secondary">
                  <Brain className="h-7 w-7 text-accent-purple" />
                </div>
              </div>
              <div className="pt-1">
                <h2 className="text-base font-semibold text-text-primary">OWL 推理引擎</h2>
                <p className="text-[13px] text-text-secondary leading-relaxed mt-1.5 max-w-[480px]">
                  基于 OWL DL 推理引擎，对当前本体进行一致性检查、继承关系推导、类型推断、隐式关系发现和路径探索。支持 HermiT、Openllet、Pellet 等多种推理器。
                </p>
                <div className="flex items-center gap-2 mt-3">
                  <div className="flex items-center gap-1 text-[11px] text-text-muted"><Zap className="h-3 w-3 text-accent-yellow" /><span>选择推理器</span></div>
                  <ChevronRight className="h-3 w-3 text-text-muted" />
                  <div className="flex items-center gap-1 text-[11px] text-text-muted"><Play className="h-3 w-3 text-accent-green" /><span>启动引擎</span></div>
                  <ChevronRight className="h-3 w-3 text-text-muted" />
                  <div className="flex items-center gap-1 text-[11px] text-accent-purple font-medium"><Search className="h-3 w-3" /><span>探索结果</span></div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { icon: Shield, title: '本体诊断', desc: '一致性检查、等价检测、互斥冲突、孤立类识别', color: '#f44747' },
                { icon: GitBranch, title: '类推理', desc: '继承链推导、属性继承、隐式关系发现、影响分析', color: '#c586c0' },
                { icon: User, title: '实例推理', desc: '类型推断、属性画像、关系网络、关系链', color: '#569cd6' },
                { icon: Route, title: '交互探索', desc: '实体间路径搜索、假设推理', color: '#4ec9b0' },
              ].map((item) => (
                <div key={item.title} className="group flex items-start gap-3 rounded-lg border border-border bg-bg-secondary p-4 transition-colors hover:border-border cursor-default">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${item.color}14` }}>
                    <item.icon className="h-4 w-4" style={{ color: item.color }} />
                  </div>
                  <div>
                    <div className="text-[12px] font-medium text-text-primary">{item.title}</div>
                    <div className="text-[10px] text-text-muted mt-1 leading-relaxed">{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 栏 + 内容 */}
      {result && (
        <Tabs value={mainTab} onValueChange={setMainTab} className="flex flex-col flex-1 min-h-0 gap-0">
          <div className="border-b border-border bg-bg-secondary px-4 py-0">
            <TabsList className="bg-transparent border-0 p-0 gap-0 h-auto min-h-[44px]">
              <TabsTrigger value="diagnosis" className="data-[state=active]:bg-bg-primary data-[state=active]:border-b-[3px] data-[state=active]:border-accent-red rounded-none border-0 text-[12px] text-text-muted data-[state=active]:text-text-primary py-3 px-5 h-auto gap-2"><Shield className="h-3.5 w-3.5" />本体诊断</TabsTrigger>
              <TabsTrigger value="class" className="data-[state=active]:bg-bg-primary data-[state=active]:border-b-[3px] data-[state=active]:border-accent-purple rounded-none border-0 text-[12px] text-text-muted data-[state=active]:text-text-primary py-3 px-5 h-auto gap-2"><GitBranch className="h-3.5 w-3.5" />类推理</TabsTrigger>
              <TabsTrigger value="instance" className="data-[state=active]:bg-bg-primary data-[state=active]:border-b-[3px] data-[state=active]:border-accent-blue rounded-none border-0 text-[12px] text-text-muted data-[state=active]:text-text-primary py-3 px-5 h-auto gap-2"><User className="h-3.5 w-3.5" />实例推理</TabsTrigger>
              <TabsTrigger value="explore" className="data-[state=active]:bg-bg-primary data-[state=active]:border-b-[3px] data-[state=active]:border-accent-green rounded-none border-0 text-[12px] text-text-muted data-[state=active]:text-text-primary py-3 px-5 h-auto gap-2"><Route className="h-3.5 w-3.5" />交互探索</TabsTrigger>
              <TabsTrigger value="rules" className="data-[state=active]:bg-bg-primary data-[state=active]:border-b-[3px] data-[state=active]:border-accent-purple rounded-none border-0 text-[12px] text-text-muted data-[state=active]:text-text-primary py-3 px-5 h-auto gap-2"><Target className="h-3.5 w-3.5" />规则推理</TabsTrigger>
            </TabsList>
          </div>

          {/* ====== Tab 1: 本体诊断 ====== */}
          <TabsContent value="diagnosis" className="flex-1 min-h-0 m-0 p-0">
            <div className="flex h-full">
              <div className="w-[320px] shrink-0 border-r border-border">
                <div className="px-3 py-2 border-b border-border bg-bg-secondary">
                  <span className="text-[11px] font-semibold text-text-primary">问题列表</span>
                  <span className="text-[10px] text-text-muted ml-2">({result.issues.length})</span>
                </div>
                <ScrollArea className="h-[calc(100%-33px)]">
                  {result.issues.length === 0 ? (
                    <div className="flex flex-col items-center py-10">
                      <CheckCircle2 className="h-8 w-8 text-accent-green mb-2" />
                      <p className="text-[11px] text-accent-green">本体健康，无问题</p>
                    </div>
                  ) : (
                    result.issues.map((issue, i) => (
                      <div key={i} onClick={() => setSelectedIssue(i)}
                        className={`cursor-pointer border-b border-border px-3 py-2 transition-colors ${selectedIssue === i ? 'bg-accent-blue/10' : 'hover:bg-bg-secondary'}`}>
                        <div className="flex items-center gap-2">
                          {issue.level === 'error' ? <AlertCircle className="h-3 w-3 text-accent-red shrink-0" /> : <AlertTriangle className="h-3 w-3 text-accent-yellow shrink-0" />}
                          <IssueBadge level={issue.level} />
                          <span className="text-[10px] text-text-muted">{issue.type}</span>
                        </div>
                        <p className="text-[11px] text-text-primary mt-1 line-clamp-2">{issue.message}</p>
                      </div>
                    ))
                  )}
                </ScrollArea>
              </div>
              <div className="flex-1 p-4">
                {selectedIssue !== null && result.issues[selectedIssue] ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      {result.issues[selectedIssue].level === 'error' ? <AlertCircle className="h-5 w-5 text-accent-red" /> : <AlertTriangle className="h-5 w-5 text-accent-yellow" />}
                      <h3 className="text-sm font-semibold text-text-primary">{result.issues[selectedIssue].type}</h3>
                      <IssueBadge level={result.issues[selectedIssue].level} />
                    </div>
                    <Card className="bg-bg-secondary border-border">
                      <CardContent className="p-4">
                        <p className="text-sm text-text-primary">{result.issues[selectedIssue].message}</p>
                      </CardContent>
                    </Card>
                    <div className="text-[10px] text-text-muted">
                      {result.issues[selectedIssue].level === 'error' ? '建议修复以消除逻辑矛盾' : '此问题不影响本体一致性，但建议关注'}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full">
                    <Shield className="h-10 w-10 text-text-muted mb-3 opacity-30" />
                    <p className="text-[12px] text-text-muted">选择左侧问题查看详情</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* ====== Tab 2: 类推理 ====== */}
          <TabsContent value="class" className="flex-1 min-h-0 m-0 p-0">
            <div className="flex h-full">
              <div className="w-[260px] shrink-0 border-r border-border bg-bg-secondary flex flex-col min-h-0">
                <div className="p-2 border-b border-border">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-text-muted" />
                    <Input value={classSearch} onChange={(e) => setClassSearch(e.target.value)} placeholder="搜索类..." className="h-7 border-border bg-bg-tertiary pl-7 text-[11px]" />
                    {classSearch && <button onClick={() => setClassSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"><X className="h-3 w-3" /></button>}
                  </div>
                </div>
                <ScrollArea className="flex-1 overflow-hidden">
                  <div className="p-1.5 space-y-0">{renderClassTree(classTree)}</div>
                </ScrollArea>
              </div>
              <div className="flex-1 overflow-auto p-4">
                {classLoading ? (
                  <div className="flex items-center justify-center h-full"><Loader2 className="h-6 w-6 text-accent-purple animate-spin" /></div>
                ) : classResult ? (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-accent-purple">{classResult.label}</h3>
                    {classResult.description && (
                      <p className="text-[11px] text-text-muted -mt-2">{classResult.description}</p>
                    )}
                    {(() => {
                      const subs = result.inferredSubclasses.filter((s) => s.parentIri === classResult.iri)
                      if (subs.length === 0) return null
                      return (
                        <Card className="bg-bg-secondary border-border" id="section-subclasses">
                          <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">推断子类</CardTitle></CardHeader>
                          <CardContent className="flex flex-wrap gap-1.5">
                            {subs.map((s, i) => <Badge key={i} variant="outline" className="border-border bg-bg-primary text-[11px] text-accent-purple">{s.child}</Badge>)}
                          </CardContent>
                        </Card>
                      )
                    })()}
                    {classResult.directInstances.length > 0 && (
                      <Card className="bg-bg-secondary border-border" id="section-instances">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">实例</CardTitle></CardHeader>
                        <CardContent className="flex flex-wrap gap-1.5">
                          {classResult.directInstances.map((inst, i) => <Badge key={i} variant="outline" className="border-border bg-bg-primary text-[11px] text-accent-blue">{inst.label}</Badge>)}
                        </CardContent>
                      </Card>
                    )}
                    {classResult.equivalentClasses.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-accent-yellow">等价类</CardTitle></CardHeader>
                        <CardContent className="flex flex-wrap gap-1.5">
                          {classResult.equivalentClasses.map((e, i) => <Badge key={i} variant="outline" className="border-accent-yellow/30 bg-accent-yellow/10 text-[11px] text-accent-yellow">{e.label}</Badge>)}
                        </CardContent>
                      </Card>
                    )}
                    {classResult.disjointClasses.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-accent-red">互斥类</CardTitle></CardHeader>
                        <CardContent className="flex flex-wrap gap-1.5">
                          {classResult.disjointClasses.map((d, i) => <Badge key={i} variant="outline" className="border-accent-red/30 bg-accent-red/10 text-[11px] text-accent-red">{d.label}</Badge>)}
                        </CardContent>
                      </Card>
                    )}
                    {(() => {
                      const chains = result.inheritanceChains.filter((c) => c.from === classResult.label)
                      if (chains.length === 0) return null
                      return (
                        <Card className="bg-bg-secondary border-border">
                          <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">继承链</CardTitle></CardHeader>
                          <CardContent className="space-y-1">
                            {chains.map((ch, i) => (
                              <div key={i} className="flex items-center gap-1 text-[11px]">
                                <span className="text-accent-purple">{ch.from}</span>
                                {ch.chain.filter((l: string) => l !== 'Thing').map((l: string, j: number) => (
                                  <span key={j} className="flex items-center gap-1"><ArrowRight className="h-3 w-3 text-text-muted" /><span className="text-accent-purple">{l}</span></span>
                                ))}
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      )
                    })()}
                    {(() => {
                      const ip = result.inheritedProperties.find((p) => p.classIri === classResult.iri)
                      if (!ip) return null
                      return (
                        <Card className="bg-bg-secondary border-border">
                          <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">继承属性</CardTitle></CardHeader>
                          <CardContent>
                            {ip.inherited.map((p, i) => (
                              <div key={i} className="flex items-center gap-2 text-[11px] py-0.5">
                                <span className="text-accent-blue">{p.name}</span><span className="text-text-muted">← {p.from}</span>
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      )
                    })()}
                    {/* 自有属性 */}
                    {(() => {
                      const objProps = classResult.ownProperties.filter(p => p.type === 'object')
                      const dataProps = classResult.ownProperties.filter(p => p.type === 'data')
                      return (
                        <>
                          {/* 关系 */}
                          {objProps.length > 0 && (
                            <Card className="bg-bg-secondary border-border" id="section-properties">
                              <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">关系</CardTitle></CardHeader>
                              <CardContent>
                                <div className="space-y-2">
                                  {objProps.map((p, i) => {
                                    return (
                                      <div key={i} className="text-[11px]">
                                        <div className="flex items-center gap-2">
                                          {p.direction === 'outgoing' ? (
                                            <>
                                              <span className="text-accent-purple">{classResult.label}</span>
                                              <span className="text-accent-orange">→</span>
                                              <span className="text-accent-blue">{p.name}</span>
                                              <span className="text-text-muted">{p.ranges?.join(', ') || '—'}</span>
                                              {p.inherited && <span className="text-[9px] text-accent-yellow ml-1">继承</span>}
                                            </>
                                          ) : (
                                            <>
                                              <span className="text-text-muted">{p.ranges?.join(', ') || '—'}</span>
                                              <span className="text-accent-green">←</span>
                                              <span className="text-accent-blue">{p.name}</span>
                                              <span className="text-accent-purple">{classResult.label}</span>
                                              {p.inherited && <span className="text-[9px] text-accent-yellow ml-1">继承</span>}
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </CardContent>
                            </Card>
                          )}
                          {/* 属性 */}
                          {dataProps.length > 0 && (
                            <Card className="bg-bg-secondary border-border">
                              <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">属性</CardTitle></CardHeader>
                              <CardContent>
                                <div className="space-y-2">
                                  {dataProps.map((p, i) => {
                                    const cst = classResult.propertyConstraints?.find(c => c.iri === p.iri && c.type === 'data')
                                    return (
                                      <div key={i} className="text-[11px]">
                                        <div className="flex items-center gap-2">
                                          <span className="text-accent-blue">{p.name}</span>
                                          <span className="text-text-muted">{p.ranges?.join(', ') || '—'}</span>
                                          {p.inherited && <span className="text-[9px] text-accent-yellow shrink-0">继承</span>}
                                        </div>
                                        {cst && cst.constraints && cst.constraints.length > 0 && (
                                          <div className="flex flex-wrap gap-1 mt-0.5 ml-4">
                                            {cst.constraints.map((c, j) => (
                                              <Badge key={j} variant="outline" className="border-accent-yellow/30 bg-accent-yellow/10 text-[9px] text-accent-yellow">{c}</Badge>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })}
                                </div>
                              </CardContent>
                            </Card>
                          )}
                        </>
                      )
                    })()}
                    {/* 属性层级 */}
                    {classResult.propertyHierarchy && (
                      <>
                        {classResult.propertyHierarchy.subProperties.length > 0 && (
                          <Card className="bg-bg-secondary border-border">
                            <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">子属性</CardTitle></CardHeader>
                            <CardContent>
                              {classResult.propertyHierarchy.subProperties.map((sp, i) => (
                                <div key={i} className="flex items-center gap-1 text-[11px] py-0.5">
                                  <span className="text-accent-blue">{sp.child}</span>
                                  <ArrowRight className="h-3 w-3 text-text-muted" />
                                  <span className="text-text-muted">subPropertyOf</span>
                                  <ArrowRight className="h-3 w-3 text-text-muted" />
                                  <span className="text-accent-purple">{sp.parent}</span>
                                </div>
                              ))}
                            </CardContent>
                          </Card>
                        )}
                        {classResult.propertyHierarchy.equivalentProperties.length > 0 && (
                          <Card className="bg-bg-secondary border-border">
                            <CardHeader className="pb-2"><CardTitle className="text-xs text-accent-yellow">等价属性</CardTitle></CardHeader>
                            <CardContent>
                              {classResult.propertyHierarchy.equivalentProperties.map((ep, i) => (
                                <div key={i} className="flex items-center gap-1 text-[11px] py-0.5">
                                  <span className="text-accent-blue">{ep.prop1}</span>
                                  <span className="text-accent-yellow">≡</span>
                                  <span className="text-accent-blue">{ep.prop2}</span>
                                </div>
                              ))}
                            </CardContent>
                          </Card>
                        )}
                        {classResult.propertyHierarchy.inverse.length > 0 && (
                          <Card className="bg-bg-secondary border-border">
                            <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">逆属性</CardTitle></CardHeader>
                            <CardContent>
                              {classResult.propertyHierarchy.inverse.map((inv, i) => (
                                <div key={i} className="flex items-center gap-1 text-[11px] py-0.5">
                                  <span className="text-accent-blue">{inv.prop}</span>
                                  <span className="text-text-muted">↔</span>
                                  <span className="text-accent-blue">{inv.inverse}</span>
                                </div>
                              ))}
                            </CardContent>
                          </Card>
                        )}
                        {classResult.propertyHierarchy.chains.length > 0 && (
                          <Card className="bg-bg-secondary border-border">
                            <CardHeader className="pb-2"><CardTitle className="text-xs text-accent-green">关系链</CardTitle></CardHeader>
                            <CardContent>
                              {classResult.propertyHierarchy.chains.map((ch, i) => (
                                <div key={i} className="flex items-center gap-1 text-[11px] py-0.5">
                                  {ch.source && <span className="text-accent-blue">{ch.source}</span>}
                                  <span className="text-accent-orange">—[{ch.via}]→</span>
                                  <span className="text-accent-blue">{ch.mid}</span>
                                  <span className="text-accent-orange">—[{ch.then}]→</span>
                                  {ch.target && <span className="text-accent-blue">{ch.target}</span>}
                                </div>
                              ))}
                            </CardContent>
                          </Card>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full">
                    <GitBranch className="h-10 w-10 text-text-muted mb-3 opacity-30" />
                    <p className="text-[12px] text-text-muted">选择左侧类查看推理结果</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* ====== Tab 3: 实例推理 ====== */}
          <TabsContent value="instance" className="flex-1 min-h-0 m-0 p-0">
            <div className="flex h-full">
              {/* 左侧：类树 */}
              <div className="w-[220px] shrink-0 border-r border-border bg-bg-secondary flex flex-col min-h-0">
                <div className="p-2 border-b border-border">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-text-muted" />
                    <Input value={classSearch} onChange={(e) => setClassSearch(e.target.value)} placeholder="搜索类..." className="h-7 border-border bg-bg-tertiary pl-7 text-[11px]" />
                    {classSearch && <button onClick={() => setClassSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"><X className="h-3 w-3" /></button>}
                  </div>
                </div>
                <ScrollArea className="flex-1 overflow-hidden">
                  <div className="p-1.5 space-y-0">
                    <button onClick={() => setInstClassId('')}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] transition-colors ${!instClassId ? 'bg-accent-blue/15 text-accent-blue' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}>
                      <div className={`flex h-5 w-5 items-center justify-center rounded text-[10px] shrink-0 ${!instClassId ? 'bg-accent-blue/20' : 'bg-bg-tertiary'}`}>
                        <Box className="h-3 w-3" />
                      </div>
                      <span className="flex-1 text-left">全部</span>
                      <Badge variant="outline" className="border-border bg-bg-tertiary text-[9px] text-text-muted">{instancesFromStore.length}</Badge>
                    </button>
                    {renderInstClassTree(classTree)}
                  </div>
                </ScrollArea>
              </div>
              {/* 中间：实例 */}
              <div className="w-[260px] shrink-0 border-r border-border flex flex-col min-h-0">
                <div className="p-2 border-b border-border">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-text-muted" />
                    <Input value={instSearch} onChange={(e) => setInstSearch(e.target.value)} placeholder="搜索实例..." className="h-7 border-border bg-bg-tertiary pl-7 text-[11px]" />
                    {instSearch && <button onClick={() => setInstSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"><X className="h-3 w-3" /></button>}
                  </div>
                </div>
                <ScrollArea className="flex-1 overflow-hidden">
                  <div className="p-1">
                    {filteredInstances.length === 0 ? (
                      <div className="flex flex-col items-center py-10">
                        <p className="text-[11px] text-text-muted">该类无实例</p>
                      </div>
                    ) : (
                      filteredInstances.map((inst, i) => (
                        <div key={i} onClick={() => handleInstAnalysis(inst.id, inst.name)}
                          className={`cursor-pointer rounded px-2 py-1.5 text-[11px] transition-colors ${selectedInst === inst.id ? 'bg-accent-blue/15 text-accent-blue' : 'text-text-primary hover:bg-bg-hover'}`}>
                          <div className="flex items-center justify-between">
                            <span>{inst.name}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </div>
              {/* 右侧：实例详情 */}
              <div className="flex-1 overflow-auto p-4">
                {instLoading ? (
                  <div className="flex items-center justify-center h-full"><Loader2 className="h-6 w-6 text-accent-purple animate-spin" /></div>
                ) : instResult ? (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-accent-blue">{instResult.name}</h3>
                    {instClassId && classesFromStore.find(c => c.id === instClassId)?.description && (
                      <p className="text-[11px] text-text-muted -mt-2">
                        {classesFromStore.find(c => c.id === instClassId)!.description}
                      </p>
                    )}
                    <Card className="bg-bg-secondary border-border">
                      <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">类型</CardTitle></CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          {instResult.directTypes.filter(t => t.label !== 'Thing').map((t, i) => (
                            <div key={i} className="text-[11px]">
                              <Badge variant="outline" className="border-accent-purple/30 bg-accent-purple/10 text-[10px] text-accent-purple">{t.label}</Badge>
                            </div>
                          ))}
                        </div>
                        {instResult.typeChain.filter(t => t.label !== 'Thing').length > 0 && (
                          <div className="mt-3 pt-3 border-t border-border">
                            <div className="text-[10px] text-text-muted mb-2">继承链路</div>
                            <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
                              {instResult.typeChain.filter(t => t.label !== 'Thing').map((t, i) => (
                                <span key={i} className="flex items-center gap-1.5">
                                  {i > 0 && <ArrowRight className="h-3 w-3 text-text-muted" />}
                                  <span className="px-2 py-0.5 rounded bg-accent-purple/10 text-accent-purple border border-accent-purple/20">{t.label}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                    {instResult.propertyValues && instResult.propertyValues.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">属性</CardTitle></CardHeader>
                        <CardContent>
                          <div className="space-y-1.5">
                            {instResult.propertyValues.map((pv, i) => {
                              const issues = instResult.constraintIssues?.filter(c => c.property === pv.name) || []
                              return (
                                <div key={i}>
                                  <div className="flex items-center gap-2 text-[11px]">
                                    <span className="text-text-muted shrink-0 w-[72px] truncate">{pv.name}</span>
                                    <span className="text-text-primary truncate flex-1">{pv.value || '?'}</span>
                                    {pv.inherited && <span className="text-[9px] text-accent-yellow shrink-0">继承</span>}
                                  </div>
                                  {issues.length > 0 && (
                                    <div className="ml-[76px] mt-0.5">
                                      {issues.map((c, j) => (
                                        <div key={j} className="flex items-start gap-1.5 text-[10px] text-accent-red">
                                          <AlertCircle className="h-2.5 w-2.5 shrink-0 mt-0.5" />
                                          <span>{c.message}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                    {instResult.inheritedProperties.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">继承属性</CardTitle></CardHeader>
                        <CardContent>
                          {instResult.inheritedProperties.map((p, i) => (
                            <div key={i} className="flex items-center gap-2 text-[11px] py-0.5">
                              <span className="text-accent-blue">{p.name}</span><span className="text-text-muted">← {p.from}</span>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    )}
                    {instResult.objectRelations.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-text-primary">关系</CardTitle></CardHeader>
                        <CardContent>
                          <div className="space-y-1">
                            {instResult.objectRelations.slice(0, 10).map((r, i) => (
                              <div key={i} className="flex items-center gap-1 text-[11px]">
                                <span className="text-accent-purple">{instResult.name}</span>
                                <ArrowRight className="h-3 w-3 text-text-muted" />
                                <span className="text-accent-orange">{r.relation}</span>
                                <ArrowRight className="h-3 w-3 text-text-muted" />
                                <span className="text-accent-blue">{r.target}</span>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                    {/* 互斥冲突 */}
                    {instResult.disjointIssues && instResult.disjointIssues.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-accent-red">互斥冲突</CardTitle></CardHeader>
                        <CardContent>
                          <div className="space-y-1">
                            {instResult.disjointIssues.map((d, i) => (
                              <div key={i} className="text-[11px] text-accent-red">{d.message}</div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                    {/* 关系链 */}
                    {instResult.transitiveRelations && instResult.transitiveRelations.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-accent-green">关系链</CardTitle></CardHeader>
                        <CardContent>
                          <div className="space-y-1">
                            {instResult.transitiveRelations.map((tr, i) => (
                              <div key={i} className="flex items-center gap-1 text-[11px] flex-wrap">
                                <span className={tr.sourceInstance ? 'text-accent-blue' : 'text-text-muted'}>{tr.sourceInstance || tr.source}</span>
                                <span className="text-accent-orange">—[{tr.via}]→</span>
                                <span className={tr.midInstance ? 'text-accent-blue' : 'text-text-muted'}>{tr.midInstance || tr.mid}</span>
                                <span className="text-accent-orange">—[{tr.then}]→</span>
                                <span className={tr.finalInstance ? 'text-accent-blue' : 'text-text-muted'}>{tr.finalInstance || tr.target}</span>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                    {/* 基数约束 */}
                    {instResult.cardinalityIssues && instResult.cardinalityIssues.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-accent-red">基数约束</CardTitle></CardHeader>
                        <CardContent>
                          <div className="space-y-1">
                            {instResult.cardinalityIssues.map((c, i) => (
                              <div key={i} className="flex items-start gap-2 text-[11px] text-accent-red">
                                <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
                                <span>{c.message}</span>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                    {/* 反向关系 */}
                    {instResult.inverseRelations && instResult.inverseRelations.length > 0 && (
                      <Card className="bg-bg-secondary border-border">
                        <CardHeader className="pb-2"><CardTitle className="text-xs text-accent-green">反向关系</CardTitle></CardHeader>
                        <CardContent>
                          <div className="space-y-1">
                            {instResult.inverseRelations.map((ir, i) => (
                              <div key={i} className="text-[11px] text-text-muted">{ir.message}</div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full">
                    <User className="h-10 w-10 text-text-muted mb-3 opacity-30" />
                    <p className="text-[12px] text-text-muted">点击实例查看推理结果</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* ====== Tab 4: 交互探索 ====== */}
          <TabsContent value="explore" className="flex-1 min-h-0 m-0 p-0">
            <div className="p-[5px] h-full flex items-stretch">
                {/* 路径发现 */}
                <div className="flex-1 pr-4 overflow-auto">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-green/10"><Route className="h-3.5 w-3.5 text-accent-green" /></div>
                      <div>
                        <h3 className="text-xs font-semibold text-text-primary">路径发现</h3>
                        <p className="text-[10px] text-text-muted mt-0.5">发现两个实体之间的最短关系路径</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 rounded border border-border bg-bg-tertiary p-0.5">
                      <button onClick={() => setPathMode('individual')} className={`px-2.5 py-1 rounded text-[10px] transition-colors ${pathMode === 'individual' ? 'bg-accent-blue text-white shadow-sm' : 'text-text-muted hover:text-text-secondary'}`}>实例-实例</button>
                      <button onClick={() => setPathMode('class')} className={`px-2.5 py-1 rounded text-[10px] transition-colors ${pathMode === 'class' ? 'bg-accent-blue text-white shadow-sm' : 'text-text-muted hover:text-text-secondary'}`}>类-类</button>
                      <button onClick={() => setPathMode('class-instance')} className={`px-2.5 py-1 rounded text-[10px] transition-colors ${pathMode === 'class-instance' ? 'bg-accent-blue text-white shadow-sm' : 'text-text-muted hover:text-text-secondary'}`}>类-实例</button>
                      <button onClick={() => setPathMode('instance-class')} className={`px-2.5 py-1 rounded text-[10px] transition-colors ${pathMode === 'instance-class' ? 'bg-accent-blue text-white shadow-sm' : 'text-text-muted hover:text-text-secondary'}`}>实例-类</button>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {/* 搜索条 */}
                    <div className="flex items-center gap-2 rounded-lg border border-border bg-bg-tertiary p-2">
                      <SearchableSelect
                        options={(pathMode === 'individual' || pathMode === 'instance-class') ? instanceOptions : classPathOptions}
                        value={pathStart}
                        onChange={setPathStart}
                        placeholder="选择起点"
                        className="flex-1"
                        triggerClassName="border-0 bg-transparent shadow-none"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <div className="h-px w-4 bg-accent-green/40" />
                        <ArrowRight className="h-3.5 w-3.5 text-accent-green" />
                        <div className="h-px w-4 bg-accent-green/40" />
                      </div>
                      <SearchableSelect
                        options={(pathMode === 'individual' || pathMode === 'class-instance') ? instanceOptions : classPathOptions}
                        value={pathEnd}
                        onChange={setPathEnd}
                        placeholder="选择终点"
                        className="flex-1"
                        triggerClassName="border-0 bg-transparent shadow-none"
                      />
                      <Button size="sm" className="h-6 gap-1 bg-accent-green text-[10px] text-white hover:bg-accent-green/90 border-0 shrink-0" onClick={handlePathSearch} disabled={pathLoading || !pathStart || !pathEnd}>
                        {pathLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}搜索
                      </Button>
                    </div>
                    {/* 结果 */}
                    {pathResult ? (
                      pathResult.paths.length === 0 ? (
                        <div className="flex flex-col items-center py-6 text-text-muted">
                          <Route className="h-8 w-8 mb-2 opacity-30" />
                          <p className="text-[11px]">未找到路径</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {pathResult.paths.map((p, i) => (
                            <div key={i} className="rounded-lg border border-border bg-bg-tertiary p-3">
                              <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
                                {p.nodes.map((n, j) => (
                                  <span key={j} className="flex items-center gap-1.5">
                                    {j > 0 && p.edges[j - 1] && (
                                      <span className="flex items-center gap-1">
                                        <span className="text-[9px] text-accent-orange font-medium bg-accent-orange/10 px-1.5 py-0.5 rounded">{p.edges[j - 1].relation}</span>
                                        <ArrowRight className="h-3 w-3 text-text-muted" />
                                      </span>
                                    )}
                                    <span className={`px-2 py-0.5 rounded border text-[11px] ${n.type === 'individual' ? 'bg-accent-green/10 text-accent-green border-accent-green/20' : 'bg-accent-blue/10 text-accent-blue border-accent-blue/20'}`}>
                                      {n.label}
                                    </span>
                                  </span>
                                ))}
                              </div>
                              <p className="text-[10px] text-text-muted mt-2">跳数: {p.length}</p>
                            </div>
                          ))}
                        </div>
                      )
                    ) : (
                      <div className="flex flex-col items-center py-6 text-text-muted">
                        <Route className="h-8 w-8 mb-2 opacity-20" />
                        <p className="text-[11px]">选择起点和终点，搜索最短关系路径</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* 假设推理 */}
                <div className="w-px bg-border self-stretch shrink-0" />
                <div className="flex-1 pl-4 overflow-auto">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-yellow/10"><Sparkles className="h-3.5 w-3.5 text-accent-yellow" /></div>
                    <div>
                      <h3 className="text-xs font-semibold text-text-primary">假设推理</h3>
                      <p className="text-[10px] text-text-muted mt-0.5">验证假设关系是否符合本体约束</p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {/* 命题公式 */}
                    <div className="flex items-center gap-2 rounded-lg border border-border bg-bg-tertiary p-2">
                      <SearchableSelect
                        options={instanceOptions}
                        value={hypoSource}
                        onChange={setHypoSource}
                        placeholder="源实例"
                        className="flex-1"
                        triggerClassName="border-0 bg-transparent shadow-none"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <div className="h-px w-3 bg-accent-yellow/40" />
                        <span className="text-[10px] text-accent-yellow font-medium">—</span>
                        <SearchableSelect
                          options={objPropList.map((p) => ({ value: p.iri, label: p.name }))}
                          value={hypoRelation}
                          onChange={setHypoRelation}
                          placeholder="关系"
                          className="w-auto min-w-[100px]"
                          triggerClassName="border-accent-yellow/20 bg-accent-yellow/5 text-accent-yellow"
                        />
                        <span className="text-[10px] text-accent-yellow font-medium">→</span>
                        <div className="h-px w-3 bg-accent-yellow/40" />
                      </div>
                      <SearchableSelect
                        options={instanceOptions}
                        value={hypoTarget}
                        onChange={setHypoTarget}
                        placeholder="目标实例"
                        className="flex-1"
                        triggerClassName="border-0 bg-transparent shadow-none"
                      />
                      <Button size="sm" className="h-6 gap-1 bg-accent-yellow text-[10px] text-white hover:bg-accent-yellow/90 border-0 shrink-0" onClick={handleHypo} disabled={hypoLoading || !hypoSource || !hypoRelation || !hypoTarget}>
                        {hypoLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}推理
                      </Button>
                    </div>
                    {/* 结果 */}
                    {hypoResult ? (
                      <div className={`rounded-lg border p-3 ${hypoResult.consistent ? 'border-accent-green/30 bg-accent-green/5' : 'border-accent-red/30 bg-accent-red/5'}`}>
                        <div className="flex items-center gap-2 mb-2">
                          {hypoResult.consistent ? <CheckCircle2 className="h-4 w-4 text-accent-green" /> : <AlertCircle className="h-4 w-4 text-accent-red" />}
                          <span className={`text-xs font-semibold ${hypoResult.consistent ? 'text-accent-green' : 'text-accent-red'}`}>{hypoResult.explanation}</span>
                        </div>
                        {hypoResult.conflicts.length > 0 && (
                          <div className="space-y-1.5 mt-2 pt-2 border-t border-accent-red/20">
                            {hypoResult.conflicts.map((c, i) => (
                              <div key={i} className="flex items-start gap-2 text-[11px] text-accent-red"><AlertCircle className="h-3 w-3 shrink-0 mt-0.5" /><span>{c}</span></div>
                            ))}
                          </div>
                        )}
                        {hypoResult.newInferences.length > 0 && (
                          <div className="space-y-1.5 mt-2 pt-2 border-t border-accent-green/20">
                            {hypoResult.newInferences.map((c, i) => (
                              <div key={i} className="flex items-start gap-2 text-[11px] text-accent-green"><Sparkles className="h-3 w-3 shrink-0 mt-0.5" /><span>{c}</span></div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center py-6 text-text-muted">
                        <Sparkles className="h-8 w-8 mb-2 opacity-20" />
                        <p className="text-[11px]">选择源实例、关系和目标实例，验证逻辑一致性</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </TabsContent>

          {/* ====== Tab 5: 规则推理 ====== */}
          <TabsContent value="rules" className="flex-1 min-h-0 m-0 p-0 overflow-auto">
            <div className="p-[5px] h-full">
              {ruleResults ? (
                <div className="flex gap-4 min-h-0">
                  {/* 规则列表 */}
                  <div className="w-[320px] shrink-0 space-y-1.5">
                    {ruleResults.map((r) => (
                      <button
                        key={r.ruleId}
                        onClick={() => setSelectedRuleId(r.ruleId)}
                        className={`w-full text-left rounded-lg border p-3 transition-colors ${selectedRuleId === r.ruleId ? 'border-accent-purple/30 bg-accent-purple/5' : 'border-border bg-bg-secondary hover:border-border/80'}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-text-primary truncate">{r.ruleName}</span>
                          <Badge variant="outline" className={`text-[9px] shrink-0 ml-2 ${r.hitCount > 0 ? 'border-accent-green/30 bg-accent-green/10 text-accent-green' : 'border-border bg-bg-tertiary text-text-muted'}`}>
                            {r.hitCount}/{r.totalChecked}
                          </Badge>
                        </div>
                        <p className="text-[10px] text-text-muted mt-1 line-clamp-2">{r.description}</p>
                      </button>
                    ))}
                  </div>
                  {/* 规则详情 */}
                  <div className="flex-1 min-w-0">
                    {selectedRuleId ? (() => {
                      const rule = ruleResults.find(r => r.ruleId === selectedRuleId)
                      if (!rule) return null
                      return (
                        <div className="rounded-lg border border-border bg-bg-secondary p-4 space-y-3">
                          <div>
                            <h4 className="text-xs font-semibold text-text-primary">{rule.ruleName}</h4>
                            <p className="text-[10px] text-text-muted mt-0.5">{rule.description}</p>
                          </div>
                          {/* 条件 */}
                          <div className="space-y-1">
                            <span className="text-[10px] text-text-muted">条件</span>
                            <div className="flex flex-wrap gap-1">
                              {rule.conditions.map((c, i) => (
                                <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-bg-tertiary text-text-secondary border border-border">
                                  {c.propName} {c.operator === 'gt' ? '>' : c.operator === 'gte' ? '≥' : c.operator === 'lt' ? '<' : c.operator === 'lte' ? '≤' : c.operator === 'eq' ? '=' : c.operator === 'contains' ? '包含' : c.operator} {c.value}
                                </span>
                              ))}
                              {rule.relationConditions && rule.relationConditions.length > 0 && rule.relationConditions.map((rc, i) => (
                                <span key={`rc-${i}`} className="text-[10px] px-2 py-0.5 rounded bg-accent-orange/10 text-accent-orange border border-accent-orange/20">
                                  关系: {rc.relationName || rc.relationId}
                                </span>
                              ))}
                            </div>
                          </div>
                          {/* 结论 */}
                          <div className="space-y-1">
                            <span className="text-[10px] text-text-muted">结论</span>
                            {rule.conclusions.map((c, i) => (
                              <div key={i} className="text-[10px] text-accent-purple flex items-center gap-1">
                                <ArrowRight className="h-3 w-3" />{c}
                              </div>
                            ))}
                          </div>
                          {/* 命中实例 */}
                          <div className="space-y-1">
                            <span className="text-[10px] text-text-muted">命中实例 ({rule.hitCount})</span>
                            {rule.hitInstances.length === 0 ? (
                              <p className="text-[10px] text-text-muted">无实例命中该规则</p>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {rule.hitInstances.map((inst) => (
                                  <span key={inst.id} className="text-[10px] px-2 py-0.5 rounded bg-accent-green/10 text-accent-green border border-accent-green/20">{inst.name}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })() : (
                      <div className="flex flex-col items-center justify-center h-full py-10 text-text-muted">
                        <Target className="h-8 w-8 mb-2 opacity-20" />
                        <p className="text-[11px]">选择左侧规则查看详情</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : ruleLoading ? (
                <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 text-accent-purple animate-spin" /></div>
              ) : (
                <div className="flex flex-col items-center py-8 text-text-muted">
                  <Target className="h-8 w-8 mb-2 opacity-20" />
                  <p className="text-[11px]">点击"评估规则"查看当前本体实例的规则命中情况</p>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}