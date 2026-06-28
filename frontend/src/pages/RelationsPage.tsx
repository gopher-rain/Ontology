import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Plus, Search, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'

export default function RelationsPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntology = useOntologyStore((s) => s.selectOntology)
  const relations = useOntologyStore((s) => s.relations)
  const classes = useOntologyStore((s) => s.classes)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (id) selectOntology(id)
  }, [id, selectOntology])

  const filtered = relations.filter((r) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      r.name.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    )
  })

  const getClassName = (classId: string) => classes.find((c) => c.id === classId)?.name ?? classId

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="relative w-60">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <Input
            placeholder="Search relations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border-border bg-bg-tertiary pl-9 text-sm"
          />
        </div>
        <Button className="gap-1.5 bg-accent-orange hover:bg-accent-orange/80">
          <Plus className="h-4 w-4" />
          New Relation
        </Button>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-border bg-bg-secondary">
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs text-text-muted">Relation</TableHead>
              <TableHead className="text-xs text-text-muted">Description</TableHead>
              <TableHead className="text-xs text-text-muted">Source Class</TableHead>
              <TableHead className="text-xs text-text-muted">Cardinality</TableHead>
              <TableHead className="text-xs text-text-muted">Target Class</TableHead>
              <TableHead className="text-xs text-text-muted">Properties</TableHead>
              <TableHead className="text-right text-xs text-text-muted">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((r) => (
              <TableRow key={r.id} className="border-border hover:bg-bg-hover">
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-purple/15 text-xs text-accent-purple">
                      ↔
                    </div>
                    <span className="text-sm font-medium text-text-primary">{r.name}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-text-secondary max-w-[300px]">
                  {r.description}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="border-border bg-bg-tertiary text-xs text-text-secondary">
                    {getClassName(r.sourceClassId)}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="border-border bg-bg-tertiary font-mono text-xs text-text-secondary">
                    {r.cardinality}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="border-border bg-bg-tertiary text-xs text-text-secondary">
                    {getClassName(r.targetClassId)}
                  </Badge>
                </TableCell>
                <TableCell>
                  {r.properties.length > 0 ? (
                    <div className="flex gap-1">
                      {r.properties.map((p) => (
                        <Badge key={p} variant="outline" className="border-border bg-bg-tertiary text-[11px] text-text-secondary">
                          {p}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-text-muted">—</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-text-primary">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-text-muted hover:text-accent-red">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-20 text-center text-text-muted">
                  No relations found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}