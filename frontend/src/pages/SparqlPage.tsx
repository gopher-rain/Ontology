import { useState, useCallback, useRef } from 'react'
import { useParams } from 'react-router-dom'
import Editor from '@monaco-editor/react'
import { executeSparql, describeUri, type SparqlResult, type DescribeResult } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Play, Loader2, AlertCircle, CheckCircle2, Hash, Braces } from 'lucide-react'

const EXAMPLE_QUERIES = [
  {
    name: '列出所有类',
    query: 'SELECT ?class ?label\nWHERE {\n  ?class a owl:Class .\n  ?class rdfs:label ?label .\n}\nORDER BY ?label',
  },
  {
    name: '列出所有实例及所属类',
    query: 'SELECT ?instance ?label ?classLabel\nWHERE {\n  ?instance a owl:NamedIndividual .\n  ?instance a ?class .\n  ?instance rdfs:label ?label .\n  ?class rdfs:label ?classLabel .\n  FILTER(?class != owl:NamedIndividual)\n}\nORDER BY ?classLabel ?label\nLIMIT 50',
  },
  {
    name: '列出所有 ObjectProperty 及其 domain/range',
    query: 'SELECT ?property ?label ?domain ?range\nWHERE {\n  ?property a owl:ObjectProperty .\n  ?property rdfs:label ?label .\n  OPTIONAL { ?property rdfs:domain ?domain . ?domain rdfs:label ?domainLabel }\n  OPTIONAL { ?property rdfs:range ?range . ?range rdfs:label ?rangeLabel }\n}\nORDER BY ?label',
  },
  {
    name: '列出所有约束 (Restrictions)',
    query: 'SELECT ?class ?classLabel ?prop ?propLabel ?restType\nWHERE {\n  ?class rdfs:subClassOf ?restriction .\n  ?restriction a owl:Restriction .\n  ?restriction owl:onProperty ?prop .\n  ?class rdfs:label ?classLabel .\n  ?prop rdfs:label ?propLabel .\n  OPTIONAL { ?restriction owl:someValuesFrom ?svf . BIND(CONCAT(\"someValuesFrom \", STRAFTER(STR(?svf), \"#\")) AS ?restType) }\n  OPTIONAL { ?restriction owl:allValuesFrom ?avf . BIND(CONCAT(\"allValuesFrom \", STRAFTER(STR(?avf), \"#\")) AS ?restType) }\n  OPTIONAL { ?restriction owl:cardinality ?card . BIND(CONCAT(\"exactly \", STR(?card)) AS ?restType) }\n  OPTIONAL { ?restriction owl:minCardinality ?minc . BIND(CONCAT(\"min \", STR(?minc)) AS ?restType) }\n  OPTIONAL { ?restriction owl:maxCardinality ?maxc . BIND(CONCAT(\"max \", STR(?maxc)) AS ?restType) }\n}\nORDER BY ?classLabel',
  },
  {
    name: '列出所有互斥关系 (Disjoint)',
    query: 'SELECT ?classA ?labelA ?classB ?labelB\nWHERE {\n  ?classA owl:disjointWith ?classB .\n  ?classA rdfs:label ?labelA .\n  ?classB rdfs:label ?labelB .\n  FILTER(STR(?classA) < STR(?classB))\n}\nORDER BY ?labelA',
  },
  {
    name: '每个类的实例数量',
    query: 'SELECT ?classLabel (COUNT(?instance) AS ?count)\nWHERE {\n  ?instance a owl:NamedIndividual .\n  ?instance a ?class .\n  ?class rdfs:label ?classLabel .\n  FILTER(?class != owl:NamedIndividual)\n}\nGROUP BY ?classLabel\nORDER BY DESC(?count)',
  },
  {
    name: '类的继承层级',
    query: 'SELECT ?childLabel ?parentLabel\nWHERE {\n  ?child rdfs:subClassOf ?parent .\n  ?child a owl:Class .\n  ?parent a owl:Class .\n  ?child rdfs:label ?childLabel .\n  ?parent rdfs:label ?parentLabel .\n}\nORDER BY ?parentLabel ?childLabel',
  },
  {
    name: '实例间的关系链路',
    query: 'SELECT ?sourceLabel ?relLabel ?targetLabel\nWHERE {\n  ?source a owl:NamedIndividual .\n  ?target a owl:NamedIndividual .\n  ?rel a owl:ObjectProperty .\n  ?rel rdfs:label ?relLabel .\n  ?source ?rel ?target .\n  ?source rdfs:label ?sourceLabel .\n  ?target rdfs:label ?targetLabel .\n}\nORDER BY ?sourceLabel\nLIMIT 100',
  },
  {
    name: '无实例的空类',
    query: 'SELECT ?classLabel\nWHERE {\n  ?class a owl:Class .\n  ?class rdfs:label ?classLabel .\n  FILTER NOT EXISTS {\n    ?instance a owl:NamedIndividual .\n    ?instance a ?class .\n  }\n}\nORDER BY ?classLabel',
  },
  {
    name: '指定类的所有实例及属性',
    query: '# 将 "客户" 替换为你要查询的类名\n\nSELECT ?instance ?instanceLabel ?prop ?value\nWHERE {\n  ?class rdfs:label "客户" .\n  ?instance a ?class .\n  ?instance rdfs:label ?instanceLabel .\n  ?instance ?p ?value .\n  ?p rdfs:label ?prop .\n  ?p a owl:DatatypeProperty .\n}\nORDER BY ?instanceLabel ?prop',
  },
  {
    name: '指定类的实例关系网络',
    query: '# 将 "客户" 替换为你要查询的类名\n\nSELECT ?instanceLabel ?relLabel ?targetLabel ?targetClass\nWHERE {\n  ?class rdfs:label "客户" .\n  ?instance a ?class .\n  ?instance rdfs:label ?instanceLabel .\n  ?instance ?r ?target .\n  ?r rdfs:label ?relLabel .\n  ?r a owl:ObjectProperty .\n  ?target rdfs:label ?targetLabel .\n  ?target a ?targetClass .\n  ?targetClass rdfs:label ?targetClassLabel .\n}\nORDER BY ?instanceLabel ?relLabel',
  },
  {
    name: '指定实例的全部详情',
    query: '# 将 "北京燃气集团" 替换为你要查询的实例名\n\nSELECT ?prop ?value ?type\nWHERE {\n  ?instance rdfs:label "北京燃气集团" .\n  ?instance a owl:NamedIndividual .\n  ?instance ?p ?value .\n  ?p rdfs:label ?prop .\n  OPTIONAL { ?p a ?t . FILTER(?t IN (owl:DatatypeProperty, owl:ObjectProperty)) }\n  BIND(IF(?t = owl:DatatypeProperty, \"属性\", IF(?t = owl:ObjectProperty, \"关系\", \"其他\")) AS ?type)\n}\nORDER BY ?type ?prop',
  },
  {
    name: '指定类的完整定义（属性+约束+层级）',
    query: '# 将 "客户" 替换为你要查询的类名\n\nSELECT ?aspect ?detail\nWHERE {\n  {\n    # 所属属性\n    ?p rdfs:domain ?class .\n    ?class rdfs:label "客户" .\n    ?p rdfs:label ?propLabel .\n    ?p a owl:DatatypeProperty .\n    BIND(CONCAT("属性: ", ?propLabel) AS ?detail)\n    BIND("属性" AS ?aspect)\n  } UNION {\n    # 父类\n    ?class rdfs:label "客户" .\n    ?class rdfs:subClassOf ?parent .\n    ?parent rdfs:label ?parentLabel .\n    BIND(CONCAT("父类: ", ?parentLabel) AS ?detail)\n    BIND("层级" AS ?aspect)\n  } UNION {\n    # 约束\n    ?class rdfs:label "客户" .\n    ?class rdfs:subClassOf ?rest .\n    ?rest a owl:Restriction .\n    ?rest owl:onProperty ?p .\n    ?p rdfs:label ?propLabel .\n    OPTIONAL { ?rest owl:someValuesFrom ?svf . ?svf rdfs:label ?svfLabel . BIND(CONCAT("someValuesFrom ", ?svfLabel) AS ?cst) }\n    OPTIONAL { ?rest owl:allValuesFrom ?avf . ?avf rdfs:label ?avfLabel . BIND(CONCAT("allValuesFrom ", ?avfLabel) AS ?cst) }\n    OPTIONAL { ?rest owl:cardinality ?card . BIND(CONCAT("exactly ", STR(?card)) AS ?cst) }\n    OPTIONAL { ?rest owl:minCardinality ?minc . BIND(CONCAT("min ", STR(?minc)) AS ?cst) }\n    BIND(CONCAT(?propLabel, " ", COALESCE(?cst, "?")) AS ?detail)\n    BIND("约束" AS ?aspect)\n  } UNION {\n    # 互斥\n    ?class rdfs:label "客户" .\n    ?class owl:disjointWith ?dj .\n    ?dj rdfs:label ?djLabel .\n    BIND(CONCAT("互斥: ", ?djLabel) AS ?detail)\n    BIND("互斥" AS ?aspect)\n  }\n}\nORDER BY ?aspect ?detail',
  },
]

// 缩短 URI 显示：提取 local name
function shortUri(uri: string): string {
  const hash = uri.lastIndexOf('#')
  const slash = uri.lastIndexOf('/')
  const idx = Math.max(hash, slash)
  if (idx >= 0 && idx < uri.length - 1) {
    const pref = uri.substring(0, idx + 1).replace(/\/$/, '').split('/').pop() || ''
    return `${pref}:${uri.substring(idx + 1)}`
  }
  return uri
}

function typeLabel(type: string): string {
  switch (type) {
    case 'uri': return 'URI'
    case 'literal': return 'Str'
    case 'bnode': return 'BN'
    default: return type
  }
}

// 单元格组件：hover 显示完整值和详细信息
function CellValue({ value, type, ontologyId }: { value: string; type: string; ontologyId: string }) {
  const [show, setShow] = useState(false)
  const [detail, setDetail] = useState<DescribeResult | null>(null)
  const [loading, setLoading] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout>>()
  const cacheRef = useRef<Record<string, DescribeResult>>({})

  const display = type === 'uri' ? shortUri(value) : value
  const color = type === 'uri' ? 'text-accent-purple' : type === 'literal' ? 'text-accent-green' : 'text-text-secondary'

  const handleEnter = () => {
    setShow(true)
    if (type === 'uri') {
      if (cacheRef.current[value]) {
        setDetail(cacheRef.current[value])
        return
      }
      setLoading(true)
      timerRef.current = setTimeout(async () => {
        try {
          const d = await describeUri(ontologyId, value)
          cacheRef.current[value] = d
          setDetail(d)
        } catch {
          setDetail(null)
        } finally {
          setLoading(false)
        }
      }, 200)
    }
  }

  const handleLeave = () => {
    setShow(false)
    setDetail(null)
    setLoading(false)
    if (timerRef.current) clearTimeout(timerRef.current)
  }

  return (
    <span className="relative cursor-default font-mono" onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
      <span className={color}>{display}</span>
      {show && (
        <div className="absolute bottom-full left-0 mb-1 z-50 min-w-[280px] max-w-[450px] rounded border border-border bg-bg-secondary shadow-xl">
          {/* 头部 */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-border">
            <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${type === 'uri' ? 'bg-accent-purple/20 text-accent-purple' : type === 'literal' ? 'bg-accent-green/20 text-accent-green' : 'bg-bg-tertiary text-text-muted'}`}>
              {typeLabel(type)}
            </span>
            {detail && detail.type.filter(t => !t.startsWith('rdf:')).map(t => (
              <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-accent-blue/20 text-accent-blue">{t}</span>
            ))}
            <span className="flex-1" />
            {loading && <Loader2 className="h-3 w-3 text-text-muted animate-spin" />}
          </div>
          {/* 内容 */}
          <div className="px-3 py-2 space-y-2 max-h-[320px] overflow-y-auto">
            <p className="text-[11px] text-text-primary font-mono break-all leading-relaxed">{value}</p>
            {detail && (
              <>
                {detail.label && <p className="text-[12px] text-text-primary font-semibold">{detail.label}</p>}
                {detail.comment && <p className="text-[11px] text-text-muted leading-relaxed">{detail.comment}</p>}
                {detail.classes && detail.classes.length > 0 && (
                  <div className="text-[11px] text-text-muted">
                    所属类: {detail.classes.map(c => c.label || c.uri).join(', ')}
                  </div>
                )}
                {detail.properties.length > 0 && (
                  <div className="space-y-0.5">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider">属性</div>
                    {detail.properties.map((p, i) => (
                      <div key={i} className="flex gap-2 text-[11px]">
                        <span className="text-accent-blue shrink-0">{p.property}</span>
                        <span className="text-text-secondary truncate">{p.value}</span>
                      </div>
                    ))}
                  </div>
                )}
                {detail.relations.length > 0 && (
                  <div className="space-y-0.5">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider">关系</div>
                    {detail.relations.map((r, i) => (
                      <div key={i} className="flex gap-2 text-[11px]">
                        <span className="text-accent-blue shrink-0">{r.property}</span>
                        <span className="text-accent-green">→</span>
                        <span className="text-accent-purple truncate">{r.targetLabel || r.target}</span>
                      </div>
                    ))}
                  </div>
                )}
                {detail.parents && detail.parents.length > 0 && (
                  <div className="text-[11px]"><span className="text-text-muted">父类: </span>{detail.parents.map(p => p.label).join(', ')}</div>
                )}
                {detail.children && detail.children.length > 0 && (
                  <div className="text-[11px]"><span className="text-text-muted">子类: </span>{detail.children.map(c => c.label).join(', ')}</div>
                )}
                {detail.instanceCount != null && (
                  <div className="text-[11px]"><span className="text-text-muted">实例数: </span><span className="text-text-primary">{detail.instanceCount}</span></div>
                )}
                {detail.domains && detail.domains.length > 0 && (
                  <div className="text-[11px]"><span className="text-text-muted">Domain: </span>{detail.domains.map(d => d.label).join(', ')}</div>
                )}
                {detail.ranges && detail.ranges.length > 0 && (
                  <div className="text-[11px]"><span className="text-text-muted">Range: </span>{detail.ranges.map(r => r.label).join(', ')}</div>
                )}
              </>
            )}
            {!detail && !loading && (
              <p className="text-[11px] text-text-muted italic">No details available</p>
            )}
          </div>
        </div>
      )}
    </span>
  )
}

// 结果表格
function SelectResults({ result, ontologyId }: { result: SparqlResult; ontologyId: string }) {
  if (result.type !== 'select' || !result.variables) return null
  const { variables, results: rows } = result
  const data = rows || []

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-bg-secondary">
      {/* 工具栏 */}
      <div className="flex items-center justify-between bg-bg-tertiary px-3 py-1.5 border-b border-border">
        <div className="flex items-center gap-2">
          <Hash className="h-3 w-3 text-text-muted" />
          <span className="text-[11px] text-text-primary">{data.length} result{data.length !== 1 ? 's' : ''}</span>
        </div>
        <span className="text-[11px] text-text-muted">{variables.length} column{variables.length !== 1 ? 's' : ''}</span>
      </div>
      {/* 表格 */}
      <div className="overflow-auto max-h-[calc(100vh-400px)]">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-bg-tertiary">
              <th className="sticky left-0 bg-bg-tertiary px-2 py-1.5 text-right text-[10px] font-medium text-text-muted border-r border-border w-10">#</th>
              {variables.map((v) => (
                <th key={v} className="px-3 py-1.5 text-left text-[11px] font-semibold text-accent-blue border-r border-border last:border-r-0">{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td colSpan={variables.length + 1} className="px-4 py-16 text-center text-[11px] text-text-muted">No results</td>
              </tr>
            ) : data.map((row, i) => (
              <tr key={i} className={i % 2 === 0 ? 'bg-bg-primary' : 'bg-bg-secondary'}>
                <td className="sticky left-0 px-2 py-1 text-right text-[10px] text-text-muted border-r border-border font-mono select-none" style={{ backgroundColor: i % 2 === 0 ? 'var(--bg-primary)' : 'var(--bg-secondary)' }}>
                  {i + 1}
                </td>
                {variables.map((v) => {
                  const cell = row[v]
                  return (
                    <td key={v} className="px-3 py-1 text-[12px] border-r border-border last:border-r-0">
                      {cell ? <CellValue value={cell.value} type={cell.type} ontologyId={ontologyId} /> : <span className="text-text-muted italic">null</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* 状态栏 */}
      <div className="flex items-center gap-4 bg-bg-tertiary px-3 py-1 border-t border-border">
        <span className="text-[10px] text-text-muted">{data.length} rows x {variables.length} columns</span>
        <span className="text-[10px] text-accent-green">{data.length > 0 ? 'Query executed successfully' : 'No matching records'}</span>
      </div>
    </div>
  )
}

export default function SparqlPage() {
  const { id } = useParams<{ id: string }>()
  const [query, setQuery] = useState('')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<SparqlResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedExample, setSelectedExample] = useState('')

  const handleRun = useCallback(async () => {
    if (!id || !query.trim()) return
    setRunning(true)
    setError(null)
    setResult(null)
    try {
      const r = await executeSparql(id, query)
      setResult(r)
    } catch (err: any) {
      setError(err.message || '查询失败')
    } finally {
      setRunning(false)
    }
  }, [id, query])

  const handleExample = (name: string) => {
    setSelectedExample(name)
    const ex = EXAMPLE_QUERIES.find((e) => e.name === name)
    if (ex) setQuery(ex.query)
  }

  return (
    <div className="flex h-full flex-col bg-bg-primary">
      {/* 编辑器 */}
      <div className="border-b border-border bg-bg-secondary p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[11px] font-semibold text-text-primary uppercase tracking-wider">SPARQL Query</h2>
            <Select value={selectedExample} onValueChange={handleExample}>
              <SelectTrigger className="h-6 border-border bg-bg-tertiary text-[11px] text-text-primary min-w-[150px]">
                <SelectValue placeholder="示例查询" />
              </SelectTrigger>
              <SelectContent className="border-border bg-bg-secondary">
                {EXAMPLE_QUERIES.map((e) => (
                  <SelectItem key={e.name} value={e.name} className="text-[11px] text-text-primary">{e.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            size="sm"
            className="h-6 gap-1 bg-accent-blue text-[11px] text-white hover:bg-accent-blue/90 border-0"
            onClick={handleRun}
            disabled={running || !query.trim()}
          >
            {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
            {running ? 'Running...' : 'Execute'}
          </Button>
        </div>
        <Editor
          height="180px"
          defaultLanguage="sparql"
          value={query}
          onChange={(val) => { setQuery(val || ''); setSelectedExample('') }}
          theme="vs-dark"
          options={{
            minimap: { enabled: false },
            fontSize: 12,
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            padding: { top: 8, bottom: 8 },
            automaticLayout: true,
          }}
        />
      </div>

      {/* 结果 */}
      <div className="flex-1 overflow-auto p-3">
        {error && (
          <div className="flex items-start gap-2 rounded border border-accent-red/30 bg-accent-red/10 p-3 mb-3">
            <AlertCircle className="h-4 w-4 text-accent-red shrink-0 mt-0.5" />
            <pre className="text-[11px] text-accent-red whitespace-pre-wrap font-mono">{error}</pre>
          </div>
        )}
        {result && result.type === 'ask' && (
          <div className="rounded border border-border bg-bg-secondary p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className={`h-5 w-5 ${result.result ? 'text-accent-green' : 'text-text-muted'}`} />
              <span className="text-[13px] font-mono text-text-primary">{result.result ? 'TRUE' : 'FALSE'}</span>
            </div>
          </div>
        )}
        {result && result.type === 'select' && <SelectResults result={result} ontologyId={id || ''} />}
      </div>
    </div>
  )
}