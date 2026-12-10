import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, FileSpreadsheet, Mail, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { friendlyDbError } from '@/features/projects/api'
import { projectKeys, useProjects } from '@/features/projects/hooks'
import { contactsApi } from '@/features/tools/hooks'
import { ContactForm } from '@/features/tools/contacts/ContactsTab'
import { ContactsImportDialog } from '@/features/tools/contacts/ContactsImportDialog'
import { TemplatesTab } from '@/features/tools/templates/TemplatesTab'
import type { Contact } from '@/features/tools/types'
import { DEFAULT_PHASES, useAppSettings, type AppSettings } from './useAppSettings'
import { phaseRenames, tagCounts, validateWorkspace, type PhaseRow, type WorkspaceValues } from './admin-logic'

const SETTINGS_KEY = ['app-settings']

function Card({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-6 rounded border border-border bg-surface p-6">
      <h2 id={`${id}-heading`} className="mb-1 font-serif text-lg font-bold">
        {title}
      </h2>
      {description ? <p className="mb-5 text-sm text-muted">{description}</p> : <div className="mb-4" />}
      {children}
    </section>
  )
}

export function AdminSettings() {
  const { data: settings, isLoading, error } = useAppSettings()
  if (isLoading) return <Skeleton className="h-96" aria-label="Loading settings" />
  if (error || !settings) return <Alert tone="error">{error?.message ?? 'Settings could not be loaded.'}</Alert>
  return (
    <div className="flex flex-col gap-6">
      <WorkspaceCard settings={settings} />
      <PhasesCard settings={settings} />
      <TagsCard />
      <Card id="templates" title="Checklist templates">
        <TemplatesTab />
      </Card>
      <DirectoryCard />
    </div>
  )
}

function WorkspaceCard({ settings }: { settings: AppSettings }) {
  const qc = useQueryClient()
  const initial: WorkspaceValues = {
    workspace_name: settings.workspace_name,
    currency: settings.currency,
    stale_update_days: String(settings.stale_update_days),
    blocked_alert_days: String(settings.blocked_alert_days),
    max_upload_mb: String(settings.max_upload_mb),
  }
  const [v, setV] = useState(initial)
  const [errors, setErrors] = useState<Partial<Record<keyof WorkspaceValues, string>>>({})
  const [saving, setSaving] = useState(false)
  const set = (k: keyof WorkspaceValues) => (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.value }))
  const dirty = JSON.stringify(v) !== JSON.stringify(initial)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const { errors: errs, values } = validateWorkspace(v)
    setErrors(errs)
    if (!values) return
    setSaving(true)
    const { error } = await supabase.from('app_settings').update(values).eq('id', true)
    setSaving(false)
    if (error) {
      toast.error(friendlyDbError(error).message)
      return
    }
    await qc.invalidateQueries({ queryKey: SETTINGS_KEY })
    toast.success('Workspace settings saved.')
  }

  return (
    <Card id="workspace" title="Workspace" description="These apply to everyone.">
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <FormField id="ws-name" label="Workspace name" hint="Shown at the top of printed reports." error={errors.workspace_name}>
          <Input value={v.workspace_name} maxLength={80} onChange={set('workspace_name')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="ws-stale" label="Stale after (days)" hint="A project with no status update for this long is flagged." error={errors.stale_update_days}>
            <Input type="number" inputMode="numeric" min={1} max={365} value={v.stale_update_days} onChange={set('stale_update_days')} />
          </FormField>
          <FormField id="ws-blocked" label="Blocked alert after (days)" hint="A task Blocked for this long is flagged." error={errors.blocked_alert_days}>
            <Input type="number" inputMode="numeric" min={1} max={365} value={v.blocked_alert_days} onChange={set('blocked_alert_days')} />
          </FormField>
          <FormField id="ws-currency" label="Currency" hint="Three-letter code, such as USD, EUR or GBP." error={errors.currency}>
            <Input
              value={v.currency}
              maxLength={3}
              onChange={(e) => setV((o) => ({ ...o, currency: e.target.value.toUpperCase() }))}
              list="currency-codes"
              autoComplete="off"
            />
          </FormField>
          <FormField id="ws-upload" label="Largest upload (MB)" hint="Per file, from 1 to 50." error={errors.max_upload_mb}>
            <Input type="number" inputMode="numeric" min={1} max={50} value={v.max_upload_mb} onChange={set('max_upload_mb')} />
          </FormField>
        </div>
        <datalist id="currency-codes">
          {['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CHF', 'MXN', 'INR'].map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div>
          <Button type="submit" disabled={!dirty || saving}>
            {saving ? 'Saving…' : 'Save workspace settings'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function PhasesCard({ settings }: { settings: AppSettings }) {
  const qc = useQueryClient()
  const { data: projects } = useProjects()
  const start = (settings.phase_names.length ? settings.phase_names : DEFAULT_PHASES).map((name, i) => ({ key: `p${i}`, original: name, name }))
  const [rows, setRows] = useState<PhaseRow[]>(start)
  const [nextKey, setNextKey] = useState(start.length)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inUse = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of projects ?? []) m.set(p.phase, (m.get(p.phase) ?? 0) + 1)
    return m
  }, [projects])
  const dirty = JSON.stringify(rows.map((r) => [r.original, r.name.trim()])) !== JSON.stringify(start.map((r) => [r.original, r.name]))

  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const next = [...rs]
      const [r] = next.splice(i, 1)
      next.splice(i + d, 0, r!)
      return next
    })

  const save = async () => {
    setError(null)
    const names = rows.map((r) => r.name.trim())
    setSaving(true)
    const { error: e } = await supabase.rpc('save_phases', {
      p_names: names,
      p_renames: phaseRenames(rows),
    })
    setSaving(false)
    if (e) {
      setError(friendlyDbError(e).message)
      return
    }
    await Promise.all([qc.invalidateQueries({ queryKey: SETTINGS_KEY }), qc.invalidateQueries({ queryKey: projectKeys.all })])
    setRows(names.map((name, i) => ({ key: `s${i}-${name}`, original: name, name })))
    toast.success('Phases saved.')
  }

  return (
    <Card
      id="phases"
      title="Phases"
      description="The stages every project moves through, in order. The last one counts as finished. Renaming a phase moves its projects with it."
    >
      <ol className="flex flex-col gap-2">
        {rows.map((r, i) => {
          const count = r.original ? (inUse.get(r.original) ?? 0) : 0
          return (
            <li key={r.key} className="flex items-center gap-2">
              <span className="w-5 text-right text-[13px] text-muted tabular-nums">{i + 1}.</span>
              <Input
                aria-label={`Phase ${i + 1} name`}
                value={r.name}
                maxLength={60}
                onChange={(e) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))}
                className="max-w-64"
              />
              <span className="hidden w-24 text-[12px] text-muted sm:inline">{count ? `${count} ${count === 1 ? 'project' : 'projects'}` : ''}</span>
              <Button size="icon" variant="ghost" className="size-8" aria-label={`Move ${r.name || 'phase'} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp aria-hidden="true" strokeWidth={1.5} />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                aria-label={`Move ${r.name || 'phase'} down`}
                disabled={i === rows.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown aria-hidden="true" strokeWidth={1.5} />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                aria-label={`Remove ${r.name || 'phase'}`}
                title={count ? 'Projects use this phase. Rename it, or move them first.' : 'Remove'}
                disabled={count > 0 || rows.length <= 2}
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              >
                <X aria-hidden="true" strokeWidth={1.5} />
              </Button>
            </li>
          )
        })}
      </ol>
      {error ? (
        <Alert tone="error" className="mt-3">
          {error}
        </Alert>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2.5">
        <Button
          variant="secondary"
          disabled={rows.length >= 12}
          onClick={() => {
            setRows((rs) => [...rs.slice(0, -1), { key: `n${nextKey}`, original: null, name: '' }, ...rs.slice(-1)])
            setNextKey((k) => k + 1)
          }}
        >
          <Plus aria-hidden="true" strokeWidth={1.5} /> Add a phase
        </Button>
        <Button disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save phases'}
        </Button>
      </div>
    </Card>
  )
}

function TagsCard() {
  const qc = useQueryClient()
  const { data: projects, isLoading } = useProjects()
  const tags = useMemo(() => tagCounts(projects ?? []), [projects])
  const [renaming, setRenaming] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const run = async (oldTag: string, newTag: string) => {
    const { data, error: e } = await supabase.rpc('rename_tag', {
      p_old: oldTag,
      p_new: newTag,
    })
    if (e) throw friendlyDbError(e)
    await qc.invalidateQueries({ queryKey: projectKeys.all })
    return Number(data ?? 0)
  }

  return (
    <Card id="tags" title="Tags" description="Rename a tag on every project at once, merge two tags by giving one the other's name, or remove a tag.">
      {isLoading ? (
        <Skeleton className="h-16" />
      ) : tags.length ? (
        <ul className="flex flex-wrap gap-2">
          {tags.map(([t, n]) => (
            <li key={t} className="inline-flex items-center gap-1 rounded-sm border border-border py-0.5 pr-0.5 pl-2 text-[13px] text-ink">
              <Tag aria-hidden="true" strokeWidth={1.5} className="size-3.5 text-muted" />
              {t}
              <span className="text-muted">({n})</span>
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label={`Rename tag ${t}`}
                onClick={() => {
                  setName(t)
                  setError(null)
                  setRenaming(t)
                }}
              >
                <Pencil aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
              </Button>
              <Button size="icon" variant="ghost" className="size-7" aria-label={`Remove tag ${t}`} onClick={() => setRemoving(t)}>
                <Trash2 aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No tags yet. Add tags to a project from its Edit dialog.</p>
      )}

      <Dialog open={renaming !== null} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent title={`Rename “${renaming ?? ''}”`} description="Every project with this tag is updated." className="max-w-md">
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault()
              const next = name.trim()
              if (!renaming) return
              if (!next) return setError('Enter a name, or use Remove instead.')
              if (next === renaming) return setRenaming(null)
              try {
                const n = await run(renaming, next)
                toast.success(`Renamed on ${n} ${n === 1 ? 'project' : 'projects'}.`)
                setRenaming(null)
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not rename the tag.')
              }
            }}
          >
            <FormField id="tag-name" label="New name" error={error ?? undefined}>
              <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </FormField>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit">Rename tag</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove the tag “${removing ?? ''}”?`}
        description="It's taken off every project. The projects themselves aren't changed otherwise."
        confirmLabel="Remove tag"
        onConfirm={async () => {
          if (!removing) return
          const n = await run(removing, '')
          toast.success(`Removed from ${n} ${n === 1 ? 'project' : 'projects'}.`)
          setRemoving(null)
        }}
      />
    </Card>
  )
}

function DirectoryCard() {
  const { data: contacts, isLoading, error } = contactsApi.useList(null)
  const remove = contactsApi.useRemove(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Contact | null>(null)
  const [uploading, setUploading] = useState(false)
  const directory = (contacts ?? []).filter((c) => c.project_id === null)
  const q = query.trim().toLowerCase()
  const shown = q ? directory.filter((c) => [c.name, c.organization, c.role, c.email].some((x) => x.toLowerCase().includes(q))) : directory

  return (
    <Card
      id="directory"
      title="Contacts directory"
      description="People any project can add from its Contacts tab. Changes here show on every project that uses them."
    >
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-52 flex-1">
          <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            aria-label="Search the directory"
            placeholder="Search name, organization or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus aria-hidden="true" strokeWidth={1.5} /> Add contact
        </Button>
        <Button variant="secondary" onClick={() => setUploading(true)}>
          <FileSpreadsheet aria-hidden="true" strokeWidth={1.5} /> Upload Excel
        </Button>
      </div>
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? (
        <Skeleton className="h-32" />
      ) : shown.length ? (
        <ul className="divide-y divide-border rounded border border-border">
          {shown.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{c.name}</p>
                <p className="truncate text-[13px] text-muted">{[c.role, c.organization].filter(Boolean).join(', ') || 'No role or organization'}</p>
              </div>
              {c.email ? (
                <a href={`mailto:${c.email}`} className="hidden items-center gap-1.5 text-[13px] text-navy hover:underline md:inline-flex">
                  <Mail aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
                  {c.email}
                </a>
              ) : null}
              <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
                <Pencil aria-hidden="true" strokeWidth={1.5} />
              </Button>
              <Button size="icon" variant="ghost" className="size-8" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}>
                <Trash2 aria-hidden="true" strokeWidth={1.5} />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{q ? 'No contacts match.' : 'The directory is empty. Add clients, vendors and partners you work with often.'}</p>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent title={editing === 'new' ? 'Add to the directory' : 'Edit contact'} className="max-w-lg">
          {editing ? (
            <ContactForm
              key={editing === 'new' ? 'new' : editing.id}
              projectId={null}
              contact={editing === 'new' ? undefined : editing}
              onDone={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <ContactsImportDialog open={uploading} onOpenChange={setUploading} existingEmails={directory.map((c) => c.email)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? 'contact'}?`}
        description="They're removed from the directory and from every project that uses them. It can't be undone."
        confirmLabel="Delete contact"
        onConfirm={async () => {
          if (!deleting) return
          await remove.mutateAsync(deleting.id)
          toast.success('Contact deleted.')
          setDeleting(null)
        }}
      />
    </Card>
  )
}
