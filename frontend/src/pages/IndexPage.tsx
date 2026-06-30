import { useNavigate } from 'react-router-dom'
import { useOntologyStore } from '@/store/ontologyStore'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { getOntologyIcon } from '@/lib/utils'

function OntologyCard({ ontology, index }: { ontology: ReturnType<typeof useOntologyStore.getState>['ontologies'][0]; index: number }) {
  const navigate = useNavigate()
  const color = ontology.color ?? '#3b82f6'
  const Icon = getOntologyIcon(ontology.icon)

  return (
    <div
      onClick={() => navigate(`/ontologies/${ontology.id}/classes`)}
      className="group cursor-pointer rounded-xl border border-[#1f1f24] bg-[#141418] p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(0,0,0,0.3)]"
      style={{
        opacity: 0,
        animation: `fadeInUp 0.5s ease forwards`,
        animationDelay: `${0.15 + index * 0.05}s`,
        borderColor: 'transparent',
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = color }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'transparent' }}
    >
      <div className="mb-3 flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${color}26` }}
          >
            <Icon className="h-[18px] w-[18px]" style={{ color }} />
          </div>
          <span className="text-[15px] font-medium leading-tight text-white">{ontology.name}</span>
        </div>
        <Badge
          className="shrink-0 rounded-full border-0 px-2.5 py-1 text-[11px] font-medium"
          style={{ backgroundColor: 'rgba(34,197,94,0.1)', color: '#22c55e' }}
        >
          Published
        </Badge>
      </div>
      <p className="mb-4 line-clamp-3 min-h-[60px] text-[13px] leading-relaxed text-[#9ca3af]">
        {ontology.description}
      </p>
      <div className="mb-4 grid grid-cols-4 gap-3">
        <div className="text-center">
          <div className="text-xl font-semibold text-white">{ontology.categories.length}</div>
          <div className="mt-0.5 text-[11px] text-[#6b7280]">Categories</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-semibold text-white">—</div>
          <div className="mt-0.5 text-[11px] text-[#6b7280]">Classes</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-semibold text-white">—</div>
          <div className="mt-0.5 text-[11px] text-[#6b7280]">Relations</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-semibold text-white">—</div>
          <div className="mt-0.5 text-[11px] text-[#6b7280]">Instances</div>
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-[#1f1f24] pt-3">
        <span className="text-xs text-[#6b7280]">{ontology.version}</span>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-xs text-[#9ca3af] hover:bg-[#1a1a1f] hover:text-white"
            onClick={(e) => {
              e.stopPropagation()
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
            Details
          </Button>
          <Button
            size="sm"
            className="h-8 bg-[#a855f7] text-xs font-medium text-white hover:bg-[#9333ea]"
            style={{ boxShadow: 'none' }}
            onClick={(e) => {
              e.stopPropagation()
              navigate(`/ontologies/${ontology.id}/classes`)
            }}
          >
            Select
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function IndexPage() {
  const ontologies = useOntologyStore((s) => s.ontologies)
  const navigate = useNavigate()
  const [detailOntology, setDetailOntology] = useState<ReturnType<typeof useOntologyStore.getState>['ontologies'][0] | null>(null)

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-12 pb-20">
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Header */}
      <div className="mb-10 text-center" style={{ animation: 'fadeInUp 0.6s ease forwards' }}>
        <div className="relative mx-auto mb-4 flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-[#1a1a1f]">
          <div className="absolute inset-0 bg-gradient-to-br from-accent-purple/10 to-transparent" />
          <div className="grid grid-cols-2 gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-2 w-2 rounded-sm bg-[#a855f7]"
                style={{ animation: `pulse 2s ease-in-out infinite`, animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
        </div>
        <style>{`
          @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
          }
        `}</style>
        <h1 className="mb-2 text-2xl font-semibold tracking-tight text-white">Select an Ontology</h1>
        <p className="text-sm text-[#9ca3af]">
          Choose an ontology to explore its knowledge graph, classes, relations and properties.
        </p>
      </div>

      {/* New Button */}
      <div className="mb-10 text-center" style={{ animation: 'fadeInUp 0.6s ease 0.1s forwards', opacity: 0 }}>
        <Button
          className="relative gap-1.5 overflow-hidden bg-[#a855f7] font-medium text-white hover:bg-[#9333ea] hover:shadow-[0_8px_24px_rgba(168,85,247,0.3)]"
          style={{ transition: 'all 0.2s ease' }}
          onClick={() => toast.info('New Ontology creation wizard coming soon!')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          New Ontology
        </Button>
      </div>

      {/* Cards Grid */}
      <div className="grid gap-5 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
        {ontologies.map((ontology, index) => (
          <OntologyCard key={ontology.id} ontology={ontology} index={index} />
        ))}
      </div>

      {/* Details Dialog */}
      <Dialog open={!!detailOntology} onOpenChange={() => setDetailOntology(null)}>
        <DialogContent className="border-[#1f1f24] bg-[#141418] sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-white">{detailOntology?.name}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-[#9ca3af]">
              {detailOntology?.description}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-4 gap-4 rounded-lg bg-[#1a1a1f] p-4">
            <div className="text-center">
              <div className="text-2xl font-semibold text-[#a855f7]">{detailOntology?.categories.length ?? 0}</div>
              <div className="mt-1 text-xs text-[#6b7280]">Categories</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-semibold text-[#a855f7]">—</div>
              <div className="mt-1 text-xs text-[#6b7280]">Classes</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-semibold text-[#a855f7]">—</div>
              <div className="mt-1 text-xs text-[#6b7280]">Relations</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-semibold text-[#a855f7]">—</div>
              <div className="mt-1 text-xs text-[#6b7280]">Instances</div>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-[#6b7280]">{detailOntology?.guide}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOntology(null)}>
              Close
            </Button>
            <Button
              className="bg-[#a855f7] hover:bg-[#9333ea]"
              onClick={() => {
                if (detailOntology) {
                  navigate(`/ontologies/${detailOntology.id}/classes`)
                  setDetailOntology(null)
                }
              }}
            >
              Select
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}