import { useMemo, useState } from 'react'
import { ClipboardList, ListPlus, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FormField } from '@/components/ui/form-field'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/EmptyState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useTasks } from '@/features/tasks/hooks'
import { templateItemsApi, templatesApi } from '../hooks'
import type { ChecklistTemplate, TemplateItem } from '../types'
import { parseItems, useApplyTemplate, useSaveTemplate } from './api'

/** Shared checklist templates. Without a project (Settings) it only manages the templates. */
export function TemplatesTab({ projectId }: { projectId?: string }) {
  const templates = templatesApi.useList(null)
  const items = templateItemsApi.useList(null)
  const remove = templatesApi.useRemove(null)
  const apply = useApplyTemplate(projectId ?? '')
  const [editing, setEditing] = useState<ChecklistTemplate | 'new' | null>(null)
  const [savingProject, setSavingProject] = useState(false)
  const [deleting, setDeleting] = useState<ChecklistTemplate | null>(null)
  const [applying, setApplying] = useState<ChecklistTemplate | null>(null)

  const itemsBy = useMemo(() => {
    const m = new Map<string, TemplateItem[]>()
    for (const i of items.data ?? []) m.set(i.template_id, [...(m.get(i.template_id) ?? []), i])
    return m
  }, [items.data])

  if (templates.isLoading || items.isLoading) return <Skeleton className="h-64" aria-label="Loading checklists" />
  const error = templates.error ?? items.error
  if (error) return <Alert tone="error">{error.message}</Alert>
  const list = templates.data ?? []

  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          {projectId
            ? 'A checklist template is a saved list of tasks. Add one to this project to create its tasks in To do. Templates are shared by every project.'
            : 'A checklist template is a saved list of tasks that anyone can add to a project from its Checklists tab.'}
        </p>
        <div className="flex gap-2">
          {projectId ? (
            <Button size="sm" variant="secondary" onClick={() => setSavingProject(true)}>
              <Save aria-hidden="true" strokeWidth={1.5} /> Save this project's tasks
            </Button>
          ) : null}
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" strokeWidth={1.5} /> New template
          </Button>
        </div>
      </div>

      {list.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((t) => {
            const its = itemsBy.get(t.id) ?? []
            return (
              <li key={t.id} className="flex flex-col gap-3 rounded border border-border bg-surface p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-[17px] text-ink">{t.name}</p>
                    <p className="text-[13px] text-muted">
                      {its.length} {its.length === 1 ? 'task' : 'tasks'}
                      {t.description ? ` · ${t.description}` : ''}
                    </p>
                  </div>
                  <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${t.name}`} title="Edit" onClick={() => setEditing(t)}>
                    <Pencil aria-hidden="true" strokeWidth={1.5} />
                  </Button>
                  <Button size="icon" variant="ghost" className="size-8" aria-label={`Delete ${t.name}`} title="Delete" onClick={() => setDeleting(t)}>
                    <Trash2 aria-hidden="true" strokeWidth={1.5} />
                  </Button>
                </div>
                {its.length ? (
                  <ol className="flex list-decimal flex-col gap-0.5 pl-5 text-[13px] text-ink">
                    {its.slice(0, 6).map((i) => (
                      <li key={i.id}>{i.title}</li>
                    ))}
                    {its.length > 6 ? <li className="list-none text-muted">and {its.length - 6} more</li> : null}
                  </ol>
                ) : null}
                {projectId ? (
                  <Button size="sm" variant="secondary" className="mt-auto self-start" disabled={!its.length || apply.isPending} onClick={() => setApplying(t)}>
                    <ListPlus aria-hidden="true" strokeWidth={1.5} /> Add to this project
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState icon={ClipboardList} title="No templates yet" description={projectId ? "Create one, or save this project's tasks as a template to reuse them." : 'Create one to reuse a list of tasks across projects.'} />
      )}

      <TemplateDialog
        template={editing === 'new' ? null : editing}
        initialItems={editing && editing !== 'new' ? (itemsBy.get(editing.id) ?? []).map((i) => i.title) : []}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      />
      {projectId ? <SaveProjectDialog projectId={projectId} open={savingProject} onOpenChange={setSavingProject} /> : null}
      <ConfirmDialog
        open={Boolean(applying)}
        onOpenChange={(o) => !o && setApplying(null)}
        title={`Add “${applying?.name ?? ''}” to this project?`}
        description={`This creates ${applying ? (itemsBy.get(applying.id) ?? []).length : 0} tasks in To do. You can edit or delete them afterwards.`}
        confirmLabel="Add tasks"
        tone="primary"
        onConfirm={async () => {
          if (!applying) return
          const n = await apply.mutateAsync(applying.id)
          toast.success(`${n} ${n === 1 ? 'task' : 'tasks'} added from “${applying.name}”.`)
          setApplying(null)
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete the “${deleting?.name ?? ''}” template?`}
        description="It's removed for every project. Tasks already added from it stay. It can't be undone."
        confirmLabel="Delete template"
        onConfirm={async () => {
          if (!deleting) return
          await remove.mutateAsync(deleting.id)
          toast.success('Template deleted.')
          setDeleting(null)
        }}
      />
    </div>
  )
}

function TemplateDialog({
  template,
  initialItems,
  open,
  onOpenChange,
}: {
  template: ChecklistTemplate | null
  initialItems: string[]
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={template ? 'Edit template' : 'New template'} className="max-w-lg">
        {open ? (
          <TemplateForm
            key={template?.id ?? 'new'}
            id={template?.id}
            name={template?.name ?? ''}
            description={template?.description ?? ''}
            items={initialItems}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function TemplateForm(props: { id?: string; name: string; description: string; items: string[]; onDone: () => void }) {
  const save = useSaveTemplate()
  const [name, setName] = useState(props.name)
  const [description, setDescription] = useState(props.description)
  const [items, setItems] = useState(props.items.join('\n'))
  const [errors, setErrors] = useState<{ name?: string; items?: string }>({})
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const list = parseItems(items)
    const errs: typeof errors = {}
    if (!name.trim()) errs.name = 'Name the template.'
    if (!list.length) errs.items = 'Add at least one task.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    try {
      await save.mutateAsync({ id: props.id, name: name.trim(), description: description.trim(), items: list })
      toast.success(props.id ? 'Template saved.' : 'Template created.')
      props.onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="template-name" label="Name" error={errors.name}>
        <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Event checklist" />
      </FormField>
      <FormField id="template-description" label="Description">
        <Input value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} placeholder="When to use it" />
      </FormField>
      <FormField id="template-items" label="Tasks" error={errors.items} hint="One task per line, in order.">
        <Textarea rows={8} value={items} onChange={(e) => setItems(e.target.value)} />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={save.isPending}>
          {props.id ? 'Save' : 'Create template'}
        </Button>
      </DialogFooter>
    </form>
  )
}

function SaveProjectDialog({ projectId, open, onOpenChange }: { projectId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Save tasks as a template" description="Choose the tasks to include. Only their titles are saved." className="max-w-lg">
        {open ? <SaveProjectForm projectId={projectId} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function SaveProjectForm({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const { data: tasks, isLoading } = useTasks(projectId)
  const save = useSaveTemplate()
  const ordered = useMemo(
    () => [...(tasks ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.sort_order - b.sort_order),
    [tasks],
  )
  const [name, setName] = useState('')
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<{ name?: string; items?: string }>({})
  const [error, setError] = useState<string | null>(null)

  if (isLoading) return <Skeleton className="h-40" />
  if (!ordered.length) return <p className="text-sm text-muted">This project has no tasks yet.</p>

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const titles = ordered.filter((t) => !skipped.has(t.id)).map((t) => t.title)
    const errs: typeof errors = {}
    if (!name.trim()) errs.name = 'Name the template.'
    if (!titles.length) errs.items = 'Choose at least one task.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    try {
      await save.mutateAsync({ name: name.trim(), description: '', items: titles })
      toast.success(`Template “${name.trim()}” saved with ${titles.length} tasks.`)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="save-template-name" label="Template name" error={errors.name}>
        <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-semibold text-ink">Tasks</legend>
        <ul className="max-h-64 overflow-y-auto rounded border border-border">
          {ordered.map((t) => (
            <li key={t.id} className="border-b border-border last:border-0">
              <label className="flex items-center gap-2 px-3 py-2 text-sm text-ink">
                <input
                  type="checkbox"
                  className="size-4 accent-navy"
                  checked={!skipped.has(t.id)}
                  onChange={(e) =>
                    setSkipped((s) => {
                      const next = new Set(s)
                      if (e.target.checked) next.delete(t.id)
                      else next.add(t.id)
                      return next
                    })
                  }
                />
                {t.title}
              </label>
            </li>
          ))}
        </ul>
        {errors.items ? (
          <p role="alert" className="text-[13px] font-medium text-off-track">
            {errors.items}
          </p>
        ) : null}
      </fieldset>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={save.isPending}>
          Save template
        </Button>
      </DialogFooter>
    </form>
  )
}
