import { useState, useMemo, useCallback, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Search, X, Boxes, User, ArrowLeftRight, FileText, Box, ChevronRight } from 'lucide-react'
import { getIconComponentByName } from '@/lib/icon-utils'

type EntityType = 'all' | 'class' | 'instance' | 'relation' | 'property'

interface SearchResult {
  id: string
  type: 'class' | 'instance' | 'relation' | 'property'
  name: string
  label?: string
  description?: string
  context?: string
  icon?: string
  iconColor?: string
}

export default function GlobalSearchPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const classes = useOntologyStore((s) => s.classes)
  const instances = useOntologyStore((s) => s.instances)
  const relations = useOntologyStore((s) => s.relations)
  const properties = useOntologyStore((s) => s.properties)
  const selectClass = useOntologyStore((s) => s.selectClass)
  const selectInstance = useOntologyStore((s) => s.selectInstance)
  const setClassSearchQuery = useOntologyStore((s) => s.setClassSearchQuery)
  const setInstanceSearchQuery = useOntologyStore((s) => s.setInstanceSearchQuery)
  const setRelationSearchQuery = useOntologyStore((s) => s.setRelationSearchQuery)
  const setPropertySearchQuery = useOntologyStore((s) => s.setPropertySearchQuery)
  const setClassViewMode = useOntologyStore((s) => s.setClassViewMode)
  const setInstanceViewMode = useOntologyStore((s) => s.setInstanceViewMode)
  const setClassGraphExploreMode = useOntologyStore((s) => s.setClassGraphExploreMode)

  const selectOntologyFromApi = useOntologyStore((s) => s.selectOntologyFromApi)

  useEffect(() => { if (id) selectOntologyFromApi(id) }, [id, selectOntologyFromApi])

  const [query, setQuery] = useState('')
  const [filterType, setFilterType] = useState<EntityType>('all')

  const results = useMemo<SearchResult[]>(() => {
    const all: SearchResult[] = []
    const q = query.toLowerCase().trim()

    if (filterType === 'all' || filterType === 'class') {
      for (const c of classes) {
        if (!q || c.name.toLowerCase().includes(q) || (c.label && c.label.toLowerCase().includes(q)) || (c.description && c.description.toLowerCase().includes(q))) {
          all.push({ id: c.id, type: 'class', name: c.name, label: c.label, description: c.description, icon: c.icon, iconColor: c.iconColor })
        }
      }
    }
    if (filterType === 'all' || filterType === 'instance') {
      for (const inst of instances) {
        if (!q || inst.name.toLowerCase().includes(q) || (inst.description && inst.description.toLowerCase().includes(q))) {
          const cls = classes.find((c) => c.id === inst.classId)
          all.push({ id: inst.id, type: 'instance', name: inst.name, description: inst.description, context: cls?.label || cls?.name })
        }
      }
    }
    if (filterType === 'all' || filterType === 'relation') {
      for (const r of relations) {
        if (!q || r.name.toLowerCase().includes(q) || (r.description && r.description.toLowerCase().includes(q))) {
          all.push({ id: r.id, type: 'relation', name: r.name, description: r.description })
        }
      }
    }
    if (filterType === 'all' || filterType === 'property') {
      for (const p of properties) {
        if (!q || p.name.toLowerCase().includes(q) || (p.description && p.description.toLowerCase().includes(q))) {
          all.push({ id: p.id, type: 'property', name: p.name, description: p.description, context: p.dataType })
        }
      }
    }

    return all.slice(0, 100)
  }, [query, filterType, classes, instances, relations, properties])

  const grouped = useMemo(() => {
    const groups: Record<string, SearchResult[]> = { class: [], instance: [], relation: [], property: [] }
    for (const r of results) {
      groups[r.type].push(r)
    }
    return groups
  }, [results])

  const entityTypes = useMemo(() => [
    { type: 'all' as EntityType, label: '全部', count: results.length, icon: Box, color: 'text-text-primary' },
    { type: 'class' as EntityType, label: '类', count: grouped.class.length, icon: Boxes, color: 'text-accent-purple' },
    { type: 'instance' as EntityType, label: '实例', count: grouped.instance.length, icon: User, color: 'text-accent-blue' },
    { type: 'relation' as EntityType, label: '关系', count: grouped.relation.length, icon: ArrowLeftRight, color: 'text-accent-orange' },
    { type: 'property' as EntityType, label: '属性', count: grouped.property.length, icon: FileText, color: 'text-accent-green' },
  ], [results.length, grouped])

  const handleSelect = useCallback((result: SearchResult) => {
    const base = `/ontologies/${id}`
    switch (result.type) {
      case 'class':
        setClassSearchQuery(result.label || result.name)
        selectClass(result.id)
        setClassGraphExploreMode(true)
        setClassViewMode('graph')
        navigate(`${base}/classes`)
        break
      case 'instance':
        setInstanceSearchQuery(result.name)
        selectInstance(result.id)
        setInstanceViewMode('graph')
        navigate(`${base}/instances`)
        break
      case 'relation':
        setRelationSearchQuery(result.name)
        navigate(`${base}/relations`)
        break
      case 'property':
        setPropertySearchQuery(result.name)
        navigate(`${base}/properties`)
        break
    }
  }, [id, navigate, selectClass, selectInstance, setClassSearchQuery, setInstanceSearchQuery, setRelationSearchQuery, setPropertySearchQuery, setClassViewMode, setInstanceViewMode, setClassGraphExploreMode])

  const typeLabels: Record<string, { label: string; icon: React.ComponentType<any>; color: string }> = {
    class: { label: '类', icon: Boxes, color: 'text-accent-purple' },
    instance: { label: '实例', icon: User, color: 'text-accent-blue' },
    relation: { label: '关系', icon: ArrowLeftRight, color: 'text-accent-orange' },
    property: { label: '属性', icon: FileText, color: 'text-accent-green' },
  }

  return (
    <div className="flex h-full">
      {/* 左侧：数据地图 */}
      <div className="w-[240px] shrink-0 border-r border-border bg-bg-secondary flex flex-col min-h-0">
        <div className="p-2 space-y-0.5">
          {entityTypes.map((et) => {
            const Icon = et.icon
            const isActive = filterType === et.type
            return (
              <button
                key={et.type}
                onClick={() => setFilterType(et.type)}
                className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[11px] transition-colors ${isActive ? 'bg-accent-blue/15 text-accent-blue' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
              >
                <div className={`flex h-6 w-6 items-center justify-center rounded text-xs ${isActive ? 'bg-accent-blue/20' : 'bg-bg-tertiary'}`}>
                  <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-accent-blue' : et.color}`} />
                </div>
                <span className="flex-1 text-left">{et.label}</span>
                <Badge variant="outline" className="border-border bg-bg-tertiary text-[9px] text-text-muted">{et.count}</Badge>
              </button>
            )
          })}
        </div>
      </div>

      {/* 右侧：搜索 + 结果 */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="p-3 border-b border-border">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索类、实例、关系、属性..."
              className="h-9 border-border bg-bg-tertiary pl-9 pr-9 text-sm text-text-primary placeholder:text-text-muted"
              autoFocus
            />
            {query && (
              <button onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-secondary">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-auto p-3">
          {query.trim() && results.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-text-muted">
              <Search className="h-8 w-8 mb-2 opacity-20" />
              <p className="text-[11px]">未找到匹配结果</p>
            </div>
          ) : !query.trim() ? (
            <div className="flex flex-col items-center py-10 text-text-muted">
              <Search className="h-8 w-8 mb-2 opacity-20" />
              <p className="text-[11px]">输入关键词搜索本体中的实体</p>
            </div>
          ) : (
            <div className="space-y-4">
              {(['class', 'instance', 'relation', 'property'] as const).map((type) => {
                const items = grouped[type]
                if (items.length === 0) return null
                const tl = typeLabels[type]
                const Icon = tl.icon
                return (
                  <div key={type}>
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className={`h-3.5 w-3.5 ${tl.color}`} />
                      <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">{tl.label}</span>
                      <Badge variant="outline" className="border-border bg-bg-tertiary text-[9px] text-text-muted">{items.length}</Badge>
                    </div>
                    <div className="space-y-1">
                      {items.map((item) => {
                        const ClassIcon = item.icon && item.type === 'class' ? (getIconComponentByName(item.icon) || Boxes) : null
                        return (
                          <button
                            key={`${item.type}-${item.id}`}
                            onClick={() => handleSelect(item)}
                            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[12px] text-text-primary hover:bg-bg-hover transition-colors text-left"
                          >
                            {item.type === 'class' && ClassIcon ? (
                              <ClassIcon className="h-4 w-4 shrink-0" style={{ color: item.iconColor || 'var(--color-accent-purple)' }} />
                            ) : (
                              <Icon className={`h-4 w-4 shrink-0 ${tl.color}`} />
                            )}
                            <span className="flex-1 truncate">{item.label && item.label !== item.name ? `${item.label}` : item.name}</span>
                            {item.context && (
                              <span className="text-[10px] text-text-muted shrink-0">{item.context}</span>
                            )}
                            <ChevronRight className="h-3 w-3 text-text-muted shrink-0 opacity-0 group-hover:opacity-100" />
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}