import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { formatDate } from '@/lib/format'
import { daysSlipped, slipLabel } from '@/lib/milestones'
import type { Milestone } from './types'

export function MoveMilestoneDialog({
  milestone,
  onClose,
  onSave,
  initialDate,
}: {
  milestone: Milestone | null
  onClose: () => void
  onSave: (m: Milestone, date: string, reason: string) => Promise<void>
  /** Pre-fill the new date (after a drag). */
  initialDate?: string
}) {
  return (
    <Dialog open={Boolean(milestone)} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent
        title="Change milestone date"
        description={milestone ? `${milestone.name} is due ${formatDate(milestone.date)}. It was first planned for ${formatDate(milestone.original_date)}.` : undefined}
      >
        {milestone ? <MoveForm key={milestone.id + (initialDate ?? '')} milestone={milestone} initialDate={initialDate} onClose={onClose} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function MoveForm({
  milestone,
  onClose,
  onSave,
  initialDate,
}: {
  milestone: Milestone
  initialDate?: string
  onClose: () => void
  onSave: (m: Milestone, date: string, reason: string) => Promise<void>
}) {
  const [date, setDate] = useState(initialDate ?? milestone.date)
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

