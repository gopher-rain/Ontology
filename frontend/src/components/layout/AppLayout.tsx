import { Outlet } from 'react-router-dom'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from './Sidebar'
import { TopBar } from './TopBar'

export function AppLayout() {
  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider>
        <div className="flex h-screen w-full overflow-hidden bg-bg-primary">
          <AppSidebar />
          <div className="flex flex-1 flex-col overflow-hidden">
            <TopBar />
            <main className="flex-1 overflow-hidden">
              <Outlet />
            </main>
          </div>
        </div>
      </SidebarProvider>
    </TooltipProvider>
  )
}