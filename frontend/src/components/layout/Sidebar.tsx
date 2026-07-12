import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useOntologyStore } from '@/store/ontologyStore'
import {
  Share2,
  Boxes,
  ArrowLeftRight,
  List,
  Zap,
  Layers,
  Search,
  Brain,
  CheckCircle,
  Download,
  Users,
  ChevronDown,
  type LucideIcon,
} from 'lucide-react'
import { getOntologyIcon } from '@/lib/utils'

interface NavItem {
  title: string
  url: string
  icon: LucideIcon
  disabled?: boolean
}

interface NavSection {
  title: string
  items: NavItem[]
}

function OntologyIcon({ iconName }: { iconName?: string }) {
  const Icon = getOntologyIcon(iconName)
  return <Icon className="size-2.5 text-white" />
}

export function AppSidebar() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()
  const ontologies = useOntologyStore((s) => s.ontologies)
  const loadOntologies = useOntologyStore((s) => s.loadOntologies)
  const currentOntology = useOntologyStore((s) =>
    s.ontologies.find((o) => o.id === id)
  )

  // 确保本体列表已加载（非首页直接访问时）
  useEffect(() => {
    if (ontologies.length === 0 || (id && !currentOntology)) {
      loadOntologies()
    }
  }, [])

  const ontologySections: NavSection[] = [
    {
      title: t('sidebar.sections.ontology'),
      items: [
        { title: t('sidebar.classes'), url: `/ontologies/${id}/classes`, icon: Boxes },
        { title: t('sidebar.relations'), url: `/ontologies/${id}/relations`, icon: ArrowLeftRight },
        { title: t('sidebar.properties'), url: `/ontologies/${id}/properties`, icon: List },
        { title: t('sidebar.instances'), url: `/ontologies/${id}/instances`, icon: Layers },
        { title: t('sidebar.actionTypes'), url: `/ontologies/${id}/action-types`, icon: Zap },
        { title: t('sidebar.inferenceRules'), url: `/ontologies/${id}/inference-rules`, icon: Brain },
      ],
    },
    {
      title: t('sidebar.sections.tools'),
      items: [
        { title: t('sidebar.globalSearch'), url: `/ontologies/${id}/search`, icon: Search },
        { title: t('sidebar.sparqlQuery'), url: `/ontologies/${id}/sparql`, icon: Search },
        { title: t('sidebar.reasoning'), url: `/ontologies/${id}/reasoning`, icon: Brain },
        { title: t('sidebar.validation'), url: `/ontologies/${id}/validation`, icon: CheckCircle },
      ],
    },
    {
      title: t('sidebar.sections.aiAgent'),
      items: [
        { title: t('sidebar.expandClasses'), url: '#', icon: Boxes, disabled: true },
        { title: t('sidebar.expandRelations'), url: '#', icon: ArrowLeftRight, disabled: true },
        { title: t('sidebar.batchCreate'), url: '#', icon: Layers, disabled: true },
        { title: t('sidebar.goalInference'), url: '#', icon: Brain, disabled: true },
        { title: t('sidebar.instanceSync'), url: '#', icon: Download, disabled: true },
      ],
    },
    {
      title: t('sidebar.sections.data'),
      items: [
        { title: t('sidebar.dataExport'), url: '#', icon: Download, disabled: true },
        { title: t('sidebar.dataImport'), url: '#', icon: Download, disabled: true },
        { title: t('sidebar.statistics'), url: '#', icon: List, disabled: true },
        { title: t('sidebar.analytics'), url: '#', icon: Brain, disabled: true },
        { title: t('sidebar.backups'), url: '#', icon: Download, disabled: true },
      ],
    },
    {
      title: t('sidebar.sections.admin'),
      items: [
        { title: t('sidebar.users'), url: '#', icon: Users, disabled: true },
        { title: t('sidebar.apiKeys'), url: '#', icon: CheckCircle, disabled: true },
        { title: t('sidebar.auditLog'), url: '#', icon: List, disabled: true },
        { title: t('sidebar.performance'), url: '#', icon: Zap, disabled: true },
        { title: t('sidebar.security'), url: '#', icon: CheckCircle, disabled: true },
        { title: t('sidebar.settings'), url: '#', icon: List, disabled: true },
      ],
    },
  ]

  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())

  const toggleGroup = (title: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(title)) {
        next.delete(title)
      } else {
        next.add(title)
      }
      return next
    })
  }

  const isActive = (url: string) => {
    if (url === '#') return false
    return location.pathname === url
  }

  return (
    <Sidebar className="border-r border-border bg-bg-secondary">
      <SidebarHeader className="flex h-14 items-center border-b border-border px-4">
        <div
          className="flex cursor-pointer items-center gap-0.5"
          onClick={() => navigate('/ontologies')}
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-md">
            <Share2 className="h-5 w-5 text-white" />
          </div>
          <span className="text-xl font-semibold text-text-primary">{t('sidebar.ontology')}</span>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {/* 本体选择器 */}
        <div className="px-3 py-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
            Current Ontology
          </p>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <div className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-bg-tertiary p-2.5 pl-3 text-left transition-colors hover:bg-bg-hover">
                <div
                  className="flex h-5 w-5 items-center justify-center rounded-md"
                  style={{
                    background: `linear-gradient(135deg, ${currentOntology?.color ?? 'var(--color-accent-cyan)'}, ${(currentOntology?.color ?? 'var(--color-accent-cyan)')}cc)`,
                  }}
                >
                  {currentOntology ? <OntologyIcon iconName={currentOntology.icon} /> : '?'}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="truncate text-[13px] font-medium text-text-primary">
                    {currentOntology ? currentOntology.name : t('sidebar.selectOntology')}
                  </div>
                  <div className="text-[11px] text-text-muted">
                    {currentOntology ? `${currentOntology.version} · ${t('common.published')}` : t('sidebar.noSelection')}
                  </div>
                </div>
                <ChevronDown className="h-3 w-3 shrink-0 text-text-muted" />
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              {ontologies.map((o) => {
                const isSelected = currentOntology?.id === o.id
                return (
                  <DropdownMenuItem
                    key={o.id}
                    onClick={() => navigate(`/ontologies/${o.id}/classes`)}
                    className="flex items-center gap-3 px-3 py-2.5"
                  >
                    <div
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded"
                        style={{
                          background: `linear-gradient(135deg, ${o.color ?? 'var(--color-accent-cyan)'}, ${(o.color ?? 'var(--color-accent-cyan)')}cc)`,
                        }}
                      >
                      <OntologyIcon iconName={o.icon} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-[13px] font-medium text-text-primary">
                        {o.name}
                      </div>
                      <div className="text-[11px] text-text-muted">
                        {o.version}
                        {isSelected && (
                          <span className="ml-1.5 text-accent-cyan">· {t('common.current')}</span>
                        )}
                      </div>
                    </div>
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* 导航分区 */}
        {ontologySections.map((section) => {
          const isCollapsed = collapsedGroups.has(section.title)
          return (
            <SidebarGroup key={section.title}>
              <SidebarGroupLabel
                className="cursor-pointer text-[10px] font-semibold uppercase tracking-wider text-text-muted hover:text-text-secondary"
                onClick={() => toggleGroup(section.title)}
              >
                {section.title}
                <ChevronDown
                  className={`ml-auto h-3 w-3 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                />
              </SidebarGroupLabel>
              {!isCollapsed && (
                <SidebarMenu>
                  {section.items.map((item) => (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton
                        onClick={() => {
                          if (!item.disabled && item.url !== '#') {
                            navigate(item.url)
                          }
                        }}
                        isActive={isActive(item.url)}
                        disabled={item.disabled}
                        tooltip={item.disabled ? t('common.comingSoon') : item.title}
                        className="text-[13px]"
                      >
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              )}
            </SidebarGroup>
          )
        })}
      </SidebarContent>
    </Sidebar>
  )
}