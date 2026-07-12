import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useOntologyStore } from '@/store/ontologyStore'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { IconPicker } from '@/components/IconPicker'
import { ColorPicker } from '@/components/ColorPicker'
import { toast } from 'sonner'
import { useState, useEffect, useRef } from 'react'
import { getOntologyIcon } from '@/lib/utils'
import * as api from '@/lib/api'
import { Upload } from 'lucide-react'

function OntologyCard({ ontology, index, onDelete }: { ontology: ReturnType<typeof useOntologyStore.getState>['ontologies'][0]; index: number; onDelete: (id: string) => void }) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const color = ontology.color ?? 'var(--color-accent-blue)'
  const Icon = getOntologyIcon(ontology.icon)

  return (
    <div
      onClick={() => navigate(`/ontologies/${ontology.id}/classes`)}
      className="group cursor-pointer rounded-xl border border-border bg-bg-secondary p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(0,0,0,0.1)] dark:hover:shadow-[0_12px_40px_rgba(0,0,0,0.3)]"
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
          <span className="text-[15px] font-medium leading-tight text-text-primary">{ontology.name}</span>
        </div>
        <Badge
          className="shrink-0 rounded-full border-0 px-2.5 py-1 text-[11px] font-medium"
          style={{ backgroundColor: 'color-mix(in srgb, var(--color-accent-green) 15%, transparent)', color: 'var(--color-accent-green)' }}
        >
          {t('index.published')}
        </Badge>
      </div>
      <p className="mb-4 line-clamp-3 min-h-[60px] text-[13px] leading-relaxed text-text-secondary">
        {ontology.description}
      </p>
      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="text-center">
          <div className="text-xl font-semibold text-text-primary">{ontology.classCount ?? '—'}</div>
          <div className="mt-0.5 text-[11px] text-text-muted">Classes</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-semibold text-text-primary">{ontology.relationCount ?? '—'}</div>
          <div className="mt-0.5 text-[11px] text-text-muted">Relations</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-semibold text-text-primary">{ontology.propertyCount ?? '—'}</div>
          <div className="mt-0.5 text-[11px] text-text-muted">Properties</div>
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        <span className="text-xs text-text-muted">{ontology.version}</span>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs text-text-muted opacity-0 transition-opacity hover:bg-red-500/10 hover:text-red-400 group-hover:opacity-100"
            onClick={(e) => {
              e.stopPropagation()
              onDelete(ontology.id)
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
            </svg>
          </Button>
          <Button
            size="sm"
            className="h-8 bg-accent-purple text-xs font-medium text-white hover:bg-accent-purple/90"
            style={{ boxShadow: 'none' }}
            onClick={(e) => {
              e.stopPropagation()
              navigate(`/ontologies/${ontology.id}/classes`)
            }}
          >
            {t('index.select')}
          </Button>
        </div>
      </div>
    </div>
  )
}

const defaultNewOntology = {
  name: '',
  description: '',
  version: '1.0.0',
  icon: 'Folder',
  color: 'var(--color-accent-purple)',
}

export default function IndexPage() {
  const { t } = useTranslation()
  const ontologies = useOntologyStore((s) => s.ontologies)
  const loadOntologies = useOntologyStore((s) => s.loadOntologies)

  useEffect(() => {
    loadOntologies()
  }, [loadOntologies])
  const navigate = useNavigate()
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState({ ...defaultNewOntology })
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.deleteOntology(deleteTarget)
      toast.success(t('index.toastDeleted'))
      useOntologyStore.setState((s) => ({
        ontologies: s.ontologies.filter((o) => o.id !== deleteTarget),
      }))
    } catch {
      toast.error(t('index.toastDeleteFailed'))
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }

  const handleCreate = async () => {
    if (!form.name.trim()) return
    setCreating(true)
    try {
      const created = await api.createOntology({
        name: form.name.trim(),
        version: form.version.trim() || '1.0.0',
        description: form.description.trim(),
        icon: form.icon,
        color: form.color,
        definition: {
          classes: [],
          relations: [],
          properties: [],
          inferenceRules: [],
          actionTypes: [],
          graphState: null,
        },
      })
      toast.success(t('index.toastCreated'))
      setCreateOpen(false)
      setForm({ ...defaultNewOntology })
      // 刷新列表并导航到新本体
      await loadOntologies()
      navigate(`/ontologies/${created.id}/classes`)
    } catch {
      toast.error(t('index.toastCreateFailed'))
    } finally {
      setCreating(false)
    }
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    try {
      await api.importOntology(file)
      toast.success(t('index.toastImportSuccess'))
      await loadOntologies()
    } catch (err: any) {
      toast.error(err.message || t('index.toastImportFailed'))
    } finally {
      setImporting(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleOpenCreate = () => {
    setForm({ ...defaultNewOntology })
    setCreateOpen(true)
  }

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
        <div className="relative mx-auto mb-4 flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-bg-tertiary">
          <div className="absolute inset-0 bg-gradient-to-br from-accent-purple/10 to-transparent" />
          <div className="grid grid-cols-2 gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-2 w-2 rounded-sm bg-accent-purple"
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
        <h1 className="mb-2 text-2xl font-semibold tracking-tight text-text-primary">{t('index.title')}</h1>
        <p className="text-sm text-text-secondary">
          {t('index.subtitle')}
        </p>
      </div>

      {/* New Button */}
      <div className="mb-10 flex items-center justify-center gap-3" style={{ animation: 'fadeInUp 0.6s ease 0.1s forwards', opacity: 0 }}>
        <Button
          className="relative gap-1.5 overflow-hidden bg-accent-purple font-medium text-white hover:bg-accent-purple/90 hover:shadow-[0_8px_24px_rgba(37,99,235,0.25)]"
          style={{ transition: 'all 0.2s ease' }}
          onClick={handleOpenCreate}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          {t('index.newOntology')}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".ttl,.owl"
          onChange={handleImport}
          className="hidden"
        />
        <Button
          variant="outline"
          disabled={importing}
          className="gap-1.5 border-border bg-transparent text-sm text-text-secondary hover:bg-bg-hover hover:text-text-primary"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          {importing ? t('index.importing') : t('index.import')}
        </Button>
      </div>

      {/* Cards Grid */}
      <div className="grid gap-5 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
        {ontologies.map((ontology, index) => (
          <OntologyCard key={ontology.id} ontology={ontology} index={index} onDelete={(id) => setDeleteTarget(id)} />
        ))}
      </div>

      {/* {t('index.newOntology')} Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="border-border bg-bg-secondary sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="text-text-primary">{t('index.createTitle')}</DialogTitle>
            <DialogDescription className="text-sm text-text-secondary">
              {t('index.createDescription')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {/* 名称 */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">{t('index.nameLabel')}</label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={t('index.namePlaceholder')}
                className="border-border bg-bg-tertiary text-sm text-text-primary placeholder:text-text-muted"
              />
            </div>
            {/* 名称 */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">{t('index.descriptionLabel')}</label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder={t('index.descriptionPlaceholder')}
                rows={3}
                className="border-border bg-bg-tertiary text-sm text-text-primary placeholder:text-text-muted resize-none"
              />
            </div>
            {/* 版本 */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary">{t('index.versionLabel')}</label>
              <Input
                value={form.version}
                onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))}
                className="w-32 border-border bg-bg-tertiary text-sm text-text-primary"
              />
            </div>
            {/* 图标 & 颜色 */}
            <div className="flex items-center gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">图标</label>
                <div className="flex h-9 w-9 items-center justify-center rounded bg-bg-tertiary border border-border">
                  <IconPicker value={form.icon} color={form.color} onChange={(icon) => setForm((f) => ({ ...f, icon }))} />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-secondary">颜色</label>
                <div className="flex h-9 w-9 items-center justify-center rounded bg-bg-tertiary border border-border">
                  <ColorPicker value={form.color} onChange={(c) => setForm((f) => ({ ...f, color: c }))} />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              className="border-border bg-transparent text-text-secondary hover:bg-bg-hover hover:text-text-primary"
            >
              {t('common.cancel')}
            </Button>
            <Button
              className="bg-accent-purple text-white hover:bg-accent-purple/90"
              onClick={handleCreate}
              disabled={!form.name.trim() || creating}
            >
              {creating ? t('index.creating') : t('index.createButton')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="border-border bg-bg-secondary">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-text-primary">{t('index.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription className="text-text-secondary">
              {t('index.deleteDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-border bg-transparent text-text-secondary hover:bg-bg-hover hover:text-text-primary">
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 text-white hover:bg-red-600"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? t('index.deleting') : t('index.deleteButton')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}