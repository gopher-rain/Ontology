import { useEffect, useState } from 'react'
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
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import { Plus, Search, Pencil, Trash2 } from 'lucide-react'
import { DATA_TYPE_LABELS } from '@/types'
import type { DataType } from '@/types'

const dataTypeColors: Record<string, string> = {
  text: 'bg-accent-purple/15 text-accent-purple',
  integer: 'bg-accent-green/15 text-accent-green',
  decimal: 'bg-accent-cyan/15 text-accent-cyan',
  boolean: 'bg-accent-red/15 text-accent-red',
  date: 'bg-accent-yellow/15 text-accent-yellow',
  datetime: 'bg-accent-yellow/15 text-accent-yellow',
}

const ROWS_PER_PAGE = 10

export default function PropertiesPage() {
  const { id } = useParams<{ id: string }>()
  const selectOntology = useOntologyStore((s) => s.selectOntology)
  const properties = useOntologyStore((s) => s.properties)
  const classes = useOntologyStore((s) => s.classes)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (id) selectOntology(id)
  }, [id, selectOntology])

  const filtered = properties.filter((p) => {
    if (!search) return true
    const q = search.toLowerCase()
    return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
  })

  const totalPages = Math.ceil(filtered.length / ROWS_PER_PAGE)
  const paginated = filtered.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE)

  const getClassName = (classId: string) => classes.find((c) => c.id === classId)?.name ?? classId

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="relative w-60">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <Input
            placeholder="Search properties..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="border-border bg-bg-tertiary pl-9 text-sm"
          />
        </div>
        <Button className="gap-1.5 bg-accent-orange hover:bg-accent-orange/80">
          <Plus className="h-4 w-4" />
          New Property
        </Button>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-border bg-bg-secondary">
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs text-text-muted">Property</TableHead>
              <TableHead className="text-xs text-text-muted">Description</TableHead>
              <TableHead className="text-xs text-text-muted">Data Type</TableHead>
              <TableHead className="text-xs text-text-muted">Class</TableHead>
              <TableHead className="text-right text-xs text-text-muted">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginated.map((p) => (
              <TableRow key={p.id} className="border-border hover:bg-bg-hover">
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <div className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-semibold ${dataTypeColors[p.dataType] ?? 'bg-gray-500/15 text-gray-400'}`}>
                      {p.dataType === 'text' ? 'T' : p.dataType === 'integer' ? '#' : p.dataType === 'decimal' ? '#' : p.dataType === 'boolean' ? '◉' : p.dataType === 'date' ? 'D' : p.dataType === 'datetime' ? 'DT' : '?'}
                    </div>
                    <span className="text-sm font-medium text-text-primary">{p.name}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-text-secondary">{p.description}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={`border-0 text-xs ${dataTypeColors[p.dataType]}`}>
                    {DATA_TYPE_LABELS[p.dataType as DataType]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="border-border bg-bg-tertiary text-xs text-text-secondary">
                    {getClassName(p.classId)}
                  </Badge>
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
            {paginated.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-20 text-center text-text-muted">
                  No properties found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-5 py-3">
            <span className="text-xs text-text-muted">
              Showing {(page - 1) * ROWS_PER_PAGE + 1}-{Math.min(page * ROWS_PER_PAGE, filtered.length)} of {filtered.length}
            </span>
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={page <= 1 ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <PaginationItem key={p}>
                    <PaginationLink
                      onClick={() => setPage(p)}
                      isActive={p === page}
                    >
                      {p}
                    </PaginationLink>
                  </PaginationItem>
                ))}
                <PaginationItem>
                  <PaginationNext
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className={page >= totalPages ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>
    </div>
  )
}