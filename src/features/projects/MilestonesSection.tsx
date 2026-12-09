import { useMemo, useState } from 'react'
import { CalendarClock, Flag, History, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FormField } from '@/components/ui/form-field'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatDate, formatShortDate } from '@/lib/format'
import { daysSlipped, isOverdue, slipLabel } from '@/lib/milestones'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import { useMilestoneActions, useMilestoneChanges, useMilestones } from './hooks'
import type { Milestone, MilestoneChange } from './types'

type DialogState =
  | { kind: 'add' }
  | { kind: 'rename'; m: Milestone }
  | { kind: 'move'; m: Milestone }
  | { kind: 'history'; m: Milestone }
  | { kind: 'delete'; m: Milestone }
  | null

export function MilestonesSection({ projectId }: { projectId: string }) {
  const { data: milestones, isLoading, error } = useMilestones(projectId)
  const ids = useMemo(() => milestones?.map((m) => m.id), [milestones])
  const { data: changes } = useMilestoneChanges(projectId, ids)
  const actions = useMilestoneActions(projectId)
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = () => setDialog(null)

  const changesFor = (id: string) => changes?.filter((c) => c.milestone_id === id) ?? []

  const toggleDone = (m: Milestone) =>
    actions.setDone.mutate(
      { id: m.id, value: !m.done },
      {
        onSuccess: () => toast.success(m.done ? `${m.name} reopened.` : `${m.name} marked done.`),
        onError: (e) => toast.error(e.message),
      },
    )

  return (
    <section aria-labelledby="milestones-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="milestones-heading" className="font-serif text-lg font-bold">
            Milestones
          </h2>
          <p className="text-sm text-muted">Every date change is recorded, so slips stay visible.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setDialog({ kind: 'add' })}>
          <Plus aria-hidden="true" strokeWidth={1.5} /> Add milestone
        </Button>
      </div>
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? (
        <Skeleton className="h-24" />
      ) : !milestones?.length ? (
        <div className="flex flex-col items-start gap-3 rounded border border-border bg-surface px-5 py-6">
          <p className="text-sm text-muted">No milestones yet. Add the key dates this project has to hit.</p>
          <Button size="sm" onClick={() => setDialog({ kind: 'add' })}>
            <Flag aria-hidden="true" strokeWidth={1.5} /> Add the first milestone
          </Button>
        </div>
      ) : (
        <div className="relative overflow-x-auto rounded border border-border bg-surface">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="w-12 py-2.5 pl-4">
                  <span className="label-caps">Done</span>
                </th>
                {['Milestone', 'Original date', 'Current date', 'Slipped', 'Moves'].map((h) => (
                  <th key={h} scope="col" className="label-caps px-3 py-2.5 font-semibold">
                    {h}
                  </th>
                ))}
                <th scope="col" className="w-12 px-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {milestones.map((m) => {
                const slip = daysSlipped(m.original_date, m.date)
                const overdue = isOverdue(m)
                const moves = changesFor(m.id).length
                return (
                  <tr key={m.id} className="border-b border-border last:border-0">
                    <td className="py-2 pl-4">
                      <input
                        type="checkbox"
                        className="size-4 accent-navy"
                        checked={m.done}
                        onChange={() => toggleDone(m)}
                        aria-label={m.done ? `Reopen ${m.name}` : `Mark ${m.name} done`}
                      />
                    </td>
                    <td className={cn('px-3 py-2 font-semibold', m.done ? 'text-muted line-through' : 'text-ink')}>{m.name}</td>
                    <td className="px-3 py-2 text-muted">{formatShortDate(m.original_date)}</td>
                    <td className="px-3 py-2">
                      <span className={cn(overdue ? 'font-semibold text-off-track' : 'text-ink')}>{formatShortDate(m.date)}</span>
                      {overdue ? <span className="ml-2 text-[12px] font-semibold text-off-track">Overdue</span> : null}
                      {m.done && m.done_at ? <span className="ml-2 text-[12px] text-muted">Done {formatShortDate(m.done_at)}</span> : null}
                    </td>
                    <td className={cn('px-3 py-2 whitespace-nowrap', slip > 0 ? 'font-semibold text-at-risk' : 'text-muted')}>
                      {slipLabel(slip)}
                    </td>
                    <td className="px-3 py-2">
                      {moves ? (
                        <Button variant="link" size="sm" className="px-0" onClick={() => setDialog({ kind: 'history', m })} aria-label={`${moves} date changes for ${m.name}, show history`}>
                          {moves}
                        </Button>
                      ) : (
                        <span className="text-muted">0</span>
                      )}
                    </td>
                    <td className="px-2 py-1 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          className="inline-flex size-9 items-center justify-center rounded text-muted hover:bg-page"
                          aria-label={`Actions for ${m.name}`}
                        >
                          <MoreHorizontal aria-hidden="true" strokeWidth={1.5} className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setDialog({ kind: 'move', m })}>
                            <CalendarClock aria-hidden="true" strokeWidth={1.5} /> Change date
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setDialog({ kind: 'rename', m })}>
                            <Pencil aria-hidden="true" strokeWidth={1.5} /> Rename
                          </DropdownMenuItem>
                          {moves ? (
                            <DropdownMenuItem onSelect={() => setDialog({ kind: 'history', m })}>
                              <History aria-hidden="true" strokeWidth={1.5} /> Date history
                            </DropdownMenuItem>
                          ) : null}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => setDialog({ kind: 'delete', m })} className="text-off-track [&_svg]:!text-off-track">
                            <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <MilestoneFormDialog
        state={dialog?.kind === 'add' || dialog?.kind === 'rename' ? dialog : null}
        onClose={close}
        onSave={async (name, date) => {
          if (dialog?.kind === 'rename') {
            await actions.rename.mutateAsync({ id: dialog.m.id, name })
            toast.success('Milestone renamed.')
          } else {
            await actions.add.mutateAsync({ name, date })
            toast.success(`${name} added.`)
          }
        }}
      />
      <MoveMilestoneDialog
        milestone={dialog?.kind === 'move' ? dialog.m : null}
        onClose={close}
        onSave={async (m, date, reason) => {
          await actions.move.mutateAsync({ id: m.id, date, reason })
          const slip = daysSlipped(m.original_date, date)
          toast.success(`${m.name} moved to ${formatDate(date)}${slip > 0 ? ` (${slipLabel(slip)} from the original date)` : ''}.`)
        }}
      />
      <HistoryDialog milestone={dialog?.kind === 'history' ? dialog.m : null} changes={dialog?.kind === 'history' ? changesFor(dialog.m.id) : []} onClose={close} />
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onOpenChange={(o) => (!o ? close() : undefined)}
        title={dialog?.kind === 'delete' ? `Delete ${dialog.m.name}?` : 'Delete milestone?'}
        description="The milestone and its date history will be removed. This can't be undone."
        confirmLabel="Delete milestone"
        onConfirm={async () => {
          if (dialog?.kind !== 'delete') return
          await actions.remove.mutateAsync(dialog.m.id)
          toast.success('Milestone deleted.')
        }}
      />
    </section>
  )
}

function MilestoneFormDialog({
  state,
  onClose,
  onSave,
}: {
  state: { kind: 'add' } | { kind: 'rename'; m: Milestone } | null
  onClose: () => void
  onSave: (name: string, date: string) => Promise<void>
}) {
  return (
    <Dialog open={Boolean(state)} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent title={state?.kind === 'rename' ? 'Rename milestone' : 'Add milestone'}>
        {state ? <MilestoneForm key={state.kind === 'rename' ? state.m.id : 'add'} state={state} onClose={onClose} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function MilestoneForm({
  state,
  onClose,
  onSave,
}: {
  state: { kind: 'add' } | { kind: 'rename'; m: Milestone }
  onClose: () => void
  onSave: (name: string, date: string) => Promise<void>
}) {
  const renaming = state.kind === 'rename'
  const [name, setName] = useState(renaming ? state.m.name : '')
  const [date, setDate] = useState('')
  const [errors, setErrors] = useState<{ name?: string; date?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const next = {
      name: name.trim() ? undefined : 'Enter a name.',
      date: renaming || date ? undefined : 'Choose a date.',
    }
    setErrors(next)
    if (next.name || next.date) return
    setBusy(true)
    setError(null)
    try {
      await onSave(name.trim(), date)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the milestone.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="milestone-name" label="Name" error={errors.name}>
        <Input autoFocus autoComplete="off" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      {!renaming ? (
        <FormField id="milestone-date" label="Due date" error={errors.date} hint="This becomes the original date that later changes are measured against.">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      ) : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : renaming ? 'Save' : 'Add milestone'}
        </Button>
      </DialogFooter>
    </form>
  )
}

function MoveMilestoneDialog({
  milestone,
  onClose,
  onSave,
}: {
  milestone: Milestone | null
  onClose: () => void
  onSave: (m: Milestone, date: string, reason: string) => Promise<void>
}) {
  return (
    <Dialog open={Boolean(milestone)} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent
        title="Change milestone date"
        description={milestone ? `${milestone.name} is due ${formatDate(milestone.date)}. It was first planned for ${formatDate(milestone.original_date)}.` : undefined}
      >
        {milestone ? <MoveForm key={milestone.id} milestone={milestone} onClose={onClose} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function MoveForm({
  milestone,
  onClose,
  onSave,
}: {
  milestone: Milestone
  onClose: () => void
  onSave: (m: Milestone, date: string, reason: string) => Promise<void>
}) {
  const [date, setDate] = useState(milestone.date)
  const [reason, setReason] = useState('')
  const [dateError, setDateError] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const slip = date ? daysSlipped(milestone.original_date, date) : 0

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!date) return setDateError('Choose a date.')
    if (date === milestone.date) return setDateError('Pick a different date, or cancel.')
    setBusy(true)
    setError(null)
    try {
      await onSave(milestone, date, reason.trim())
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the date.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField
        id="move-date"
        label="New date"
        error={dateError}
        hint={date ? `${slipLabel(slip)} compared with the original date.` : undefined}
      >
        <Input
          type="date"
          autoFocus
          value={date}
          onChange={(e) => {
            setDate(e.target.value)
            setDateError(undefined)
          }}
        />
      </FormField>
      <FormField id="move-reason" label="Reason (optional)" hint="Shown in the date history and the activity log.">
        <Textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Change date'}
        </Button>
      </DialogFooter>
    </form>
  )
}

function HistoryDialog({ milestone, changes, onClose }: { milestone: Milestone | null; changes: MilestoneChange[]; onClose: () => void }) {
  const { data: people } = usePeople()
  return (
    <Dialog open={Boolean(milestone)} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent
        title="Date history"
        description={milestone ? `${milestone.name}: first planned for ${formatDate(milestone.original_date)}.` : undefined}
        className="max-w-lg"
      >
        <ol className="flex flex-col">
          {changes.map((c) => (
            <li key={c.id} className="flex flex-col gap-0.5 border-b border-border py-3 first:pt-0 last:border-0">
              <p className="text-sm text-ink">
                <span className="font-semibold">{formatDate(c.old_date)}</span> to <span className="font-semibold">{formatDate(c.new_date)}</span>{' '}
                <span className="text-muted">({slipLabel(daysSlipped(c.old_date, c.new_date))})</span>
              </p>
              {c.reason ? <p className="text-sm text-ink">{c.reason}</p> : null}
              <p className="text-[13px] text-muted">
                {personName(people, c.changed_by)}, {formatDate(c.created_at)}
              </p>
            </li>
          ))}
        </ol>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
