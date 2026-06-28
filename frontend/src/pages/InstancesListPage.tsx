import { useEffect, useState, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, Search, Pencil, Trash2, Link2, LayoutGrid, List } from 'lucide-react'

export default function InstancesListPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const selectOntology = useOntologyStore((s) => s.selectOntology)
  const classes = useOntologyStore((s) => s.classes)
  const filters = useOntologyStore((s) => s.instanceFilters)
  const setFilters = useOntologyStore((s) => s.setInstanceFilters)
  const instances = useOntologyStore((s) => s.instances)

  const filteredInstances = useMemo(() => {
    return instances.filter((inst) => {
      if (filters.status !== 'all' && inst.status !== filters.status) return false
      if (filters.classIds.length > 0 && !filters.classIds.includes(inst.classId)) return false
      if (filters.search) {
        const q = filters.search.toLowerCase()
        if (!inst.name.toLowerCase().includes(q) && !inst.description.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [instances, filters])
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  useEffect(() => {
    if (id) selectOntology(id)
  }, [id, selectOntology])

  const getClassName = (classId: string) => classes.find((c) => c.id === classId)?.name ?? classId

  return (
    <div className="flex h-full flex-col p-6">
      {/* Top Bar */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <Input
            placeholder="Search instances..."
            value={filters.search}
            onChange={(e) => setFilters({ search: e.target.value })}
            className="border-border bg-bg-tertiary pl-9 text-sm"
          />
        </div>
        <Select
          value={filters.classIds.length === 1 ? filters.classIds[0] : 'all'}
          onValueChange={(v) => setFilters({ classIds: v === 'all' ? [] : [v] })}
        >
          <SelectTrigger className="w-36 border-border bg-bg-tertiary text-sm">
            <SelectValue placeholder="All Classes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Classes</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.status}
          onValueChange={(v) => setFilters({ status: v as 'all' | 'active' | 'archived' })}
        >
          <SelectTrigger className="w-28 border-border bg-bg-tertiary text-sm">
            <SelectValue placeholder="All Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex gap-1">
          <Button
            variant={viewMode === 'grid' ? 'default' : 'outline'}
            size="icon"
            className="h-9 w-9"
            onClick={() => setViewMode('grid')}
          >
            <LayoutGrid className="h-4 w-4" />
          </Button>
          <Button
            variant={viewMode === 'list' ? 'default' : 'outline'}
            size="icon"
            className="h-9 w-9"
            onClick={() => setViewMode('list')}
          >
            <List className="h-4 w-4" />
          </Button>
        </div>
        <Button className="gap-1.5 bg-accent-orange hover:bg-accent-orange/80">
          <Plus className="h-4 w-4" />
          New Instance
        </Button>
      </div>

      {/* Instances Grid */}
      <div className="flex-1 overflow-auto">
        {filteredInstances.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-text-muted">
            No instances found.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredInstances.map((inst) => (
              <Card
                key={inst.id}
                className="cursor-pointer border-border bg-bg-secondary transition-colors hover:border-accent-purple/50 hover:bg-bg-tertiary"
                onClick={() => navigate(`/ontologies/${id}/instances`)}
              >
                <CardContent className="p-4">
                  <div className="mb-3 flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-tertiary text-lg">
                      📋
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-sm font-medium text-text-primary">{inst.name}</div>
                      <div className="line-clamp-2 text-xs text-text-muted">{inst.description}</div>
                    </div>
                  </div>
                  <div className="mb-3 flex gap-2">
                    <Badge variant="outline" className="border-border bg-bg-tertiary text-[11px] text-text-secondary">
                      📁 {getClassName(inst.classId)}
                    </Badge>
                    <Badge variant="outline" className="border-green-500/30 text-[11px] text-green-400">
                      {inst.relations.length} relations
                    </Badge>
                  </div>
                  <div className="flex justify-end gap-1 border-t border-border pt-3">
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-text-primary">
                      <Link2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-text-primary">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-accent-red">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}