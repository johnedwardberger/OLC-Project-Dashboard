import { useMemo, useState } from 'react'
import { BookUser, Mail, Pencil, Phone, Plus, Search, Trash2, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { FindInOutlookButton } from '@/features/outlook/OutlookButtons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FormField } from '@/components/ui/form-field'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/EmptyState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { cn } from '@/lib/utils'
import { contactsApi, projectContactsApi } from '../hooks'
import type { Contact } from '../types'
import { contactMatches, projectContactList, type ProjectContactRow } from './logic'

export function ContactsTab({ projectId }: { projectId: string }) {
  const contacts = contactsApi.useList(null)
  const links = projectContactsApi.useList(projectId)
  const unlink = projectContactsApi.useRemove(projectId)
  const remove = contactsApi.useRemove(projectId)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Contact | null>(null)
  const [removing, setRemoving] = useState<ProjectContactRow | null>(null)

  const rows = useMemo(() => projectContactList(contacts.data ?? [], links.data ?? [], projectId), [contacts.data, links.data, projectId])

  if (contacts.isLoading || links.isLoading) return <Skeleton className="h-64" aria-label="Loading contacts" />
  const error = contacts.error ?? links.error
  if (error) return <Alert tone="error">{error.message}</Alert>

  const dialogs = (
    <>
      <AddContactDialog
        projectId={projectId}
        open={adding}
        onOpenChange={setAdding}
        directory={(contacts.data ?? []).filter((c) => c.project_id === null && !rows.some((r) => r.contact.id === c.id))}
      />
      <EditContactDialog projectId={projectId} contact={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing?.linkId ? `Remove ${removing.contact.name} from this project?` : `Delete ${removing?.contact.name ?? 'contact'}?`}
        description={
          removing?.linkId
            ? 'They stay in the contacts directory and on any other projects.'
            : "This contact belongs only to this project, so they are deleted. It can't be undone."
        }
        confirmLabel={removing?.linkId ? 'Remove from project' : 'Delete contact'}
        onConfirm={async () => {
          if (!removing) return
          if (removing.linkId) await unlink.mutateAsync(removing.linkId)
          else await remove.mutateAsync(removing.contact.id)
          toast.success(removing.linkId ? 'Removed from this project.' : 'Contact deleted.')
          setRemoving(null)
        }}
      />
    </>
  )

  if (!rows.length) {
    return (
      <>
        <EmptyState
          icon={BookUser}
          title="No contacts yet"
          description="Keep clients, vendors and stakeholders for this project in one place. Pick them from the directory or add someone new."
          action={
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" strokeWidth={1.5} /> Add a contact
            </Button>
          }
        />
        {dialogs}
      </>
    )
  }

  return (
    <section aria-labelledby="contacts-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="contacts-heading" className="label-caps font-sans">
          {rows.length} {rows.length === 1 ? 'contact' : 'contacts'}
        </h2>
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" strokeWidth={1.5} /> Add a contact
        </Button>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => {
          const c = row.contact
          return (
            <li key={c.id} className="flex flex-col gap-2 rounded border border-border bg-surface p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-[17px] text-ink">{c.name}</p>
                  {c.role || c.organization ? <p className="text-[13px] text-muted">{[c.role, c.organization].filter(Boolean).join(', ')}</p> : null}
                </div>
                <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${c.name}`} title="Edit" onClick={() => setEditing(c)}>
                  <Pencil aria-hidden="true" strokeWidth={1.5} />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label={row.linkId ? `Remove ${c.name} from this project` : `Delete ${c.name}`}
                  title={row.linkId ? 'Remove from project' : 'Delete'}
                  onClick={() => setRemoving(row)}
                >
                  {row.linkId ? <Unlink aria-hidden="true" strokeWidth={1.5} /> : <Trash2 aria-hidden="true" strokeWidth={1.5} />}
                </Button>
              </div>
              <div className="flex flex-col gap-1 text-sm">
                {c.email ? (
                  <a href={`mailto:${c.email}`} className="inline-flex min-w-0 items-center gap-2 text-navy hover:underline">
                    <Mail aria-hidden="true" strokeWidth={1.5} className="size-4 shrink-0 text-muted" />
                    <span className="truncate">{c.email}</span>
                  </a>
                ) : null}
                {c.phone ? (
                  <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-2 text-navy hover:underline">
                    <Phone aria-hidden="true" strokeWidth={1.5} className="size-4 shrink-0 text-muted" />
                    {c.phone}
                  </a>
                ) : null}
              </div>
              {c.notes ? <p className="line-clamp-3 text-[13px] whitespace-pre-wrap text-muted">{c.notes}</p> : null}
              {row.linkId ? <p className="mt-auto pt-1 text-[12px] text-muted">From the contacts directory</p> : null}
            </li>
          )
        })}
      </ul>
      {dialogs}
    </section>
  )
}

function AddContactDialog({
  projectId,
  open,
  onOpenChange,
  directory,
}: {
  projectId: string
  open: boolean
  onOpenChange: (o: boolean) => void
  directory: Contact[]
}) {
  const [mode, setMode] = useState<'pick' | 'new'>(directory.length ? 'pick' : 'new')
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setMode(directory.length ? 'pick' : 'new')
        onOpenChange(o)
      }}
    >
      <DialogContent title="Add a contact" className="max-w-lg">
        {open ? (
          <>
            <div role="tablist" aria-label="How to add" className="mb-4 grid grid-cols-2 gap-1 rounded border border-border bg-page p-1">
              {(
                [
                  ['pick', 'From the directory'],
                  ['new', 'Someone new'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={cn('rounded-sm px-3 py-1.5 text-[13px] font-semibold', mode === m ? 'bg-surface text-ink' : 'text-muted hover:text-ink')}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode === 'pick' ? (
              <PickFromDirectory projectId={projectId} directory={directory} onDone={() => onOpenChange(false)} onNew={() => setMode('new')} />
            ) : (
              <ContactForm projectId={projectId} onDone={() => onOpenChange(false)} />
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function PickFromDirectory({ projectId, directory, onDone, onNew }: { projectId: string; directory: Contact[]; onDone: () => void; onNew: () => void }) {
  const link = projectContactsApi.useCreate(projectId)
  const [query, setQuery] = useState('')
  const matches = directory.filter((c) => contactMatches(c, query)).slice(0, 50)

  if (!directory.length) {
    return (
      <p className="text-sm text-muted">
        The directory has nobody else to add.{' '}
        <button type="button" onClick={onNew} className="font-semibold text-navy underline underline-offset-2">
          Add someone new
        </button>
        .
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          autoFocus
          type="search"
          aria-label="Search the directory"
          placeholder="Search by name or organization"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>
      <ul className="max-h-72 overflow-y-auto rounded border border-border">
        {matches.length ? (
          matches.map((c) => (
            <li key={c.id} className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{c.name}</p>
                <p className="truncate text-[12px] text-muted">{[c.role, c.organization].filter(Boolean).join(', ') || c.email}</p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={link.isPending}
                onClick={() =>
                  link.mutate(
                    { project_id: projectId, contact_id: c.id },
                    {
                      onSuccess: () => {
                        toast.success(`${c.name} added to this project.`)
                        onDone()
                      },
                      onError: (e) => toast.error(e.message),
                    },
                  )
                }
              >
                Add
              </Button>
            </li>
          ))
        ) : (
          <li className="px-3 py-4 text-center text-sm text-muted">Nobody matches “{query}”.</li>
        )}
      </ul>
    </div>
  )
}

function EditContactDialog({ projectId, contact, onOpenChange }: { projectId: string; contact: Contact | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={Boolean(contact)} onOpenChange={onOpenChange}>
      <DialogContent
        title="Edit contact"
        description={contact?.project_id === null ? 'This contact is in the directory, so changes show on every project that uses them.' : undefined}
        className="max-w-lg"
      >
        {contact ? <ContactForm key={contact.id} projectId={projectId} contact={contact} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

/**
 * Creates a contact for this project (optionally also in the directory), or
 * edits one. With projectId null it manages the directory itself.
 */
export function ContactForm({ projectId, contact, onDone }: { projectId: string | null; contact?: Contact; onDone: () => void }) {
  const create = contactsApi.useCreate(projectId)
  const update = contactsApi.useUpdate(projectId)
  const link = projectContactsApi.useCreate(projectId)
  const [v, setV] = useState({
    name: contact?.name ?? '',
    role: contact?.role ?? '',
    organization: contact?.organization ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    notes: contact?.notes ?? '',
  })
  const [toDirectory, setToDirectory] = useState(true)
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])) as typeof v
    const errs: typeof errors = {}
    if (!clean.name) errs.name = 'Enter a name.'
    if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) errs.email = 'Enter a valid email address, or leave it blank.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    try {
      if (contact) {
        await update.mutateAsync({ id: contact.id, patch: clean })
        toast.success('Contact saved.')
      } else if (projectId && toDirectory) {
        const created = await create.mutateAsync({ ...clean, project_id: null })
        await link.mutateAsync({ project_id: projectId, contact_id: created.id })
        toast.success(`${clean.name} added to this project and the directory.`)
      } else {
        await create.mutateAsync({ ...clean, project_id: projectId })
        toast.success(`${clean.name} added.`)
      }
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {contact ? null : <FindInOutlookButton onPick={(p) => setV((o) => ({ ...o, ...p }))} />}
      <FormField id="contact-name" label="Name" error={errors.name}>
        <Input value={v.name} maxLength={200} onChange={set('name')} autoComplete="off" />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="contact-role" label="Role">
          <Input value={v.role} maxLength={200} onChange={set('role')} placeholder="Project manager" />
        </FormField>
        <FormField id="contact-org" label="Organization">
          <Input value={v.organization} maxLength={200} onChange={set('organization')} />
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="contact-email" label="Email" error={errors.email}>
          <Input type="email" value={v.email} maxLength={320} onChange={set('email')} autoComplete="off" />
        </FormField>
        <FormField id="contact-phone" label="Phone">
          <Input type="tel" value={v.phone} maxLength={50} onChange={set('phone')} autoComplete="off" />
        </FormField>
      </div>
      <FormField id="contact-notes" label="Notes">
        <Textarea rows={2} value={v.notes} maxLength={5000} onChange={set('notes')} />
      </FormField>
      {!contact && projectId ? (
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={toDirectory} onChange={(e) => setToDirectory(e.target.checked)} className="size-4 accent-navy" />
          Also add to the contacts directory, so other projects can use them
        </label>
      ) : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={create.isPending || update.isPending || link.isPending}>
          {contact ? 'Save' : 'Add contact'}
        </Button>
      </DialogFooter>
    </form>
  )
}
