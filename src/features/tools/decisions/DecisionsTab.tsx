import { useState } from 'react'
import { Gavel, Pencil, Plus, Trash2 } from 'lucide-react'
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
import { formatDate } from '@/lib/format'
import { useAuth } from '@/features/auth/auth-context'
import { decisionsApi } from '../hooks'
import type { Decision } from '../types'

const today = () => new Date().toLocaleDateString('en-CA')

export function DecisionsTab({ projectId }: { projectId: string }) {
  const { data: decisions, isLoading, error } = decisionsApi.useList(projectId)
  const remove = decisionsApi.useRemove(projectId)
  const [editing, setEditing] = useState<Decision | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<Decision | null>(null)

  if (isLoading) return <Skeleton className="h-64" aria-label="Loading decisions" />
  if (error) return <Alert tone="error">{error.message}</Alert>

  const dialog = (
    <DecisionDialog
      projectId={projectId}
      decision={editing}
      open={creating || Boolean(editing)}
      onOpenChange={(o) => {
        if (!o) {
          setCreating(false)
          setEditing(null)
        }
      }}
    />
  )

  if (!decisions?.length) {
    return (
      <>
        <EmptyState
          icon={Gavel}
          title="No decisions logged"
          description="Record what was decided, why, and who decided, so nobody has to dig through email later."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" strokeWidth={1.5} /> Log a decision
            </Button>
          }
        />
        {dialog}
      </>
    )
  }

  return (
    <section aria-labelledby="decisions-heading" className="flex max-w-4xl flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="decisions-heading" className="label-caps font-sans">
          {decisions.length} {decisions.length === 1 ? 'decision' : 'decisions'}
        </h2>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" strokeWidth={1.5} /> Log a decision
        </Button>
      </div>
      <ol className="rounded border border-border bg-surface">
        {decisions.map((d) => (
          <li key={d.id} className="group flex gap-4 border-b border-border px-5 py-4 last:border-0">
            <time dateTime={d.decided_on} className="w-24 shrink-0 pt-0.5 text-[13px] text-muted">
              {formatDate(d.decided_on)}
            </time>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-[15px] font-semibold whitespace-pre-wrap text-ink">{d.decision}</p>
              {d.rationale ? <p className="text-sm whitespace-pre-wrap text-muted">{d.rationale}</p> : null}
              {d.decided_by ? <p className="text-[13px] text-muted">Decided by {d.decided_by}</p> : null}
            </div>
            <div className="flex shrink-0 items-start gap-1">
              <Button size="icon" variant="ghost" className="size-8" aria-label="Edit decision" title="Edit" onClick={() => setEditing(d)}>
                <Pencil aria-hidden="true" strokeWidth={1.5} />
              </Button>
              <Button size="icon" variant="ghost" className="size-8" aria-label="Delete decision" title="Delete" onClick={() => setDeleting(d)}>
                <Trash2 aria-hidden="true" strokeWidth={1.5} />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      {dialog}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this decision?"
        description="It is removed from the log for everyone. It can't be undone."
        confirmLabel="Delete decision"
        onConfirm={async () => {
          if (!deleting) return
          await remove.mutateAsync(deleting.id)
          toast.success('Decision deleted.')
          setDeleting(null)
        }}
      />
    </section>
  )
}

interface DialogProps {
  projectId: string
  decision: Decision | null
  open: boolean
  onOpenChange: (o: boolean) => void
}

function DecisionDialog(props: DialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent title={props.decision ? 'Edit decision' : 'Log a decision'} className="max-w-lg">
        {props.open ? <DecisionForm key={props.decision?.id ?? 'new'} {...props} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function DecisionForm({ projectId, decision, onOpenChange }: DialogProps) {
  const { profile } = useAuth()
  const create = decisionsApi.useCreate(projectId)
  const update = decisionsApi.useUpdate(projectId)
  const [text, setText] = useState(decision?.decision ?? '')
  const [rationale, setRationale] = useState(decision?.rationale ?? '')
  const [by, setBy] = useState(decision?.decided_by ?? profile?.display_name ?? '')
  const [on, setOn] = useState(decision?.decided_on ?? today())
  const [textError, setTextError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return setTextError('Write what was decided.')
    const values = { decision: text.trim(), rationale: rationale.trim(), decided_by: by.trim(), decided_on: on || today() }
    try {
      if (decision) await update.mutateAsync({ id: decision.id, patch: values })
      else await create.mutateAsync({ project_id: projectId, ...values })
      toast.success(decision ? 'Decision saved.' : 'Decision logged.')
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="decision-text" label="Decision" error={textError}>
        <Textarea rows={2} value={text} maxLength={2000} onChange={(e) => (setText(e.target.value), setTextError(undefined))} />
      </FormField>
      <FormField id="decision-why" label="Why" hint="The reasons, and any options that were ruled out.">
        <Textarea rows={3} value={rationale} maxLength={5000} onChange={(e) => setRationale(e.target.value)} />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="decision-by" label="Decided by">
          <Input value={by} maxLength={200} onChange={(e) => setBy(e.target.value)} placeholder="Name or group" />
        </FormField>
        <FormField id="decision-on" label="Date">
          <Input type="date" value={on} onChange={(e) => setOn(e.target.value)} />
        </FormField>
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={create.isPending || update.isPending}>
          {decision ? 'Save' : 'Log decision'}
        </Button>
      </DialogFooter>
    </form>
  )
}
