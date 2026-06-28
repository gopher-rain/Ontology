import { useLocation, useParams } from 'react-router-dom'
import { useState } from 'react'
import { SidebarTrigger } from '@/components/ui/sidebar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { useOntologyStore } from '@/store/ontologyStore'
import { ChevronRight, Plus, Bell, Search, Save, List, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CreateClassDialog } from '@/components/CreateClassDialog'

const breadcrumbLabels: Record<string, string> = {
  ontologies: 'Ontologies',
  classes: 'Classes',
  relations: 'Relations',
  properties: 'Properties',
  instances: 'Instances',
  list: 'List',
  'action-types': 'Action Types',
  topology: 'Topology',
  'page-configs': 'Page Configs',
}

export function TopBar() {
  const location = useLocation()
  const { id } = useParams<{ id: string }>()
  const currentOntology = useOntologyStore((s) =>
    s.ontologies.find((o) => o.id === id)
  )
  const classSearchQuery = useOntologyStore((s) => s.classSearchQuery)
  const setClassSearchQuery = useOntologyStore((s) => s.setClassSearchQuery)
  const classListPanelVisible = useOntologyStore((s) => s.classListPanelVisible)
  const toggleClassListPanel = useOntologyStore((s) => s.toggleClassListPanel)
  const focusMode = useOntologyStore((s) => s.focusMode)
  const toggleFocusMode = useOntologyStore((s) => s.toggleFocusMode)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const saveOntology = useOntologyStore((s) => s.saveOntology)
  const pendingNodePositions = useOntologyStore((s) => s.pendingNodePositions)
  const pendingEdgeHandles = useOntologyStore((s) => s.pendingEdgeHandles)
  const isDirty = useOntologyStore((s) => s.isDirty)
  const hasPending = isDirty
    || (pendingNodePositions !== null && Object.keys(pendingNodePositions).length > 0)
    || (pendingEdgeHandles !== null && Object.keys(pendingEdgeHandles).length > 0)
  const [saved, setSaved] = useState(false)

  const segments = location.pathname.split('/').filter(Boolean).filter(s => s !== 'ontologies')
  const isClassesPage = location.pathname.includes('/classes')

  const handleSavePosition = () => {
    if (!id) return
    saveOntology(id)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-bg-secondary px-4">
      <div className="flex items-center gap-3">
        <SidebarTrigger className="text-text-secondary hover:text-text-primary" />
        <Breadcrumb>
          <BreadcrumbList>
            {segments.map((seg, i) => {
              const isLast = i === segments.length - 1
              const label = currentOntology && seg === id ? currentOntology.name : (breadcrumbLabels[seg] ?? seg)
              const href = '/' + segments.slice(0, i + 1).join('/')

              return (
                <div key={seg} className="flex items-center gap-1.5">
                  {i > 0 && (
                    <BreadcrumbSeparator>
                      <ChevronRight className="h-3 w-3 text-text-muted" />
                    </BreadcrumbSeparator>
                  )}
                  <BreadcrumbItem>
                    <BreadcrumbLink
                      href={href}
                      className={`text-[13px] ${isLast ? 'font-medium text-text-primary' : 'text-text-secondary hover:text-text-primary'}`}
                    >
                      {label}
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                </div>
              )
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex items-center gap-2">
        {isClassesPage && id && (
          <>
            <div className="relative w-56">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <Input
                placeholder="Search classes..."
                value={classSearchQuery}
                onChange={(e) => setClassSearchQuery(e.target.value)}
                className="h-8 border-border bg-bg-tertiary pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted"
              />
            </div>
            <Button
              size="sm"
              variant="ghost"
              disabled={!hasPending}
              className={`h-8 gap-1.5 text-xs ${saved ? 'text-green-500' : 'text-text-secondary hover:text-text-primary'} disabled:opacity-30`}
              onClick={handleSavePosition}
            >
              <Save className="h-3.5 w-3.5" />
              {saved ? 'Saved' : 'Save'}
            </Button>
            <ToggleGroup type="multiple" className="border border-border rounded-md">
              <ToggleGroupItem
                value="list"
                aria-label="Toggle class list"
                className={`h-8 w-8 px-2 ${classListPanelVisible ? 'bg-bg-tertiary text-text-primary' : ''}`}
                onClick={toggleClassListPanel}
              >
                <List className="h-3.5 w-3.5" />
              </ToggleGroupItem>
              <ToggleGroupItem
                value="focus"
                aria-label="Toggle focus mode"
                className={`h-8 w-8 px-2 ${focusMode ? 'bg-bg-tertiary text-text-primary' : ''}`}
                onClick={toggleFocusMode}
              >
                <Share2 className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </ToggleGroup>
          </>
        )}
        {id && (
          <Button
            size="sm"
            className="h-8 gap-1.5 bg-accent-purple text-xs hover:bg-accent-purple/90"
            onClick={() => setCreateDialogOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            New Class
          </Button>
        )}
        <Button variant="ghost" size="icon" className="h-8 w-8 text-text-secondary hover:text-text-primary">
          <Bell className="h-4 w-4" />
        </Button>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-accent-purple to-accent-blue text-xs font-semibold text-white">
          G
        </div>
      </div>

      <CreateClassDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} />
    </header>
  )
}