import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { useEffect } from 'react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { DataLoading } from '@/components/DataLoading'
import { useOntologyStore } from '@/store/ontologyStore'

export function AppLayout() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const dataLoading = useOntologyStore((s) => s.dataLoading)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        if (id) navigate(`/ontologies/${id}/search`)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [id, navigate])

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider>
        <div className="flex h-screen w-full overflow-hidden bg-bg-primary">
          <AppSidebar />
          <div className="flex flex-1 flex-col overflow-hidden">
            <TopBar />
            <main className="flex-1 overflow-hidden">
              <ErrorBoundary>
                {dataLoading ? <DataLoading /> : <Outlet />}
              </ErrorBoundary>
            </main>
          </div>
        </div>
      </SidebarProvider>
    </TooltipProvider>
  )
}