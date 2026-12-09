import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { cn } from '@/lib/utils'
import { usePeople } from '@/features/people/usePeople'
import { risksApi } from '../hooks'
import type { Risk, RiskStatus, RiskType } from '../types'
import { IMPACT_LABELS, LIKELIHOOD_LABELS, levelStyles, riskLevel } from './logic'

interface Props {
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  risk?: Risk | null
  /** Start a new risk in this heat-map cell. */
  initialCell?: { likelihood: number; impact: number } | null
}

export function RiskDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent title={props.risk ? 'Edit risk' : 'New risk or issue'} className="max-w-lg">
        {props.open ? <RiskForm key={props.risk?.id ?? 'new'} {...props} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function RiskForm({ projectId, onOpenChange, risk, initialCell }: Props) {
  const { data: people } = usePeople()
  const create = risksApi.useCreate(projectId)
  const update = risksApi.useUpdate(projectId)
  const remove = risksApi.useRemove(projectId)
  const [title, setTitle] = useState(risk?.title ?? '')
  const [type, setType] = useState<RiskType>(risk?.type ?? 'risk')
  const [likelihood, setLikelihood] = useState(risk?.likelihood ?? initialCell?.likelihood ?? 3)
  const [impact, setImpact] = useState(risk?.impact ?? initialCell?.impact ?? 3)
  const [owner, setOwner] = useState(risk?.owner ?? '')
  const [mitigation, setMitigation] = useState(risk?.mitigation ?? '')
  const [status, setStatus] = useState<RiskStatus>(risk?.status ?? 'open')
  const [titleError, setTitleError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const owners = (people ?? []).filter((p) => p.status === 'active' || p.id === risk?.owner)
  const score = likelihood * impact
  const s = levelStyles[riskLevel(score)]
  const busy = create.isPending || update.isPending || remove.isPending

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return setTitleError('Describe the risk in a few words.')
    const values = { title: title.trim(), type, likelihood, impact, owner: owner || null, mitigation: mitigation.trim(), status }
    try {
      if (risk) await update.mutateAsync({ id: risk.id, patch: values })
      else await create.mutateAsync({ project_id: projectId, ...values })
      toast.success(risk ? 'Risk saved.' : type === 'issue' ? 'Issue added.' : 'Risk added.')
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="risk-title" label="Title" error={titleError}>
        <Input value={title} maxLength={300} autoComplete="off" onChange={(e) => (setTitle(e.target.value), setTitleError(undefined))} />
      </FormField>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-semibold text-ink">Type</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['risk', 'Risk', 'Might happen'],
              ['issue', 'Issue', 'Already happening'],
            ] as const
          ).map(([v, label, hint]) => (
            <label
              key={v}
              className={cn(
                'flex cursor-pointer flex-col rounded border px-3 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-navy',
                type === v ? 'border-navy bg-navy/5' : 'border-border hover:bg-page',
              )}
            >
              <input type="radio" name="risk-type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
              <span className="text-sm font-semibold text-ink">{label}</span>
              <span className="text-[12px] text-muted">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="risk-likelihood" label="Likelihood">
          <Select value={likelihood} onChange={(e) => setLikelihood(Number(e.target.value))}>
            {LIKELIHOOD_LABELS.map((l, i) => (
              <option key={l} value={i + 1}>
                {i + 1}: {l}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="risk-impact" label="Impact">
          <Select value={impact} onChange={(e) => setImpact(Number(e.target.value))}>
            {IMPACT_LABELS.map((l, i) => (
              <option key={l} value={i + 1}>
                {i + 1}: {l}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <p className="-mt-1 text-[13px] text-muted" aria-live="polite">
        Score <span className={cn('font-semibold', s.text)}>{score}</span> ({s.label.toLowerCase()})
      </p>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="risk-owner" label="Owner">
          <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">No owner</option>
            {owners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name || p.email}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="risk-status" label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as RiskStatus)}>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </Select>
        </FormField>
      </div>
      <FormField id="risk-mitigation" label="Mitigation" hint="What you're doing to prevent it or reduce the damage.">
        <Textarea rows={3} value={mitigation} maxLength={5000} onChange={(e) => setMitigation(e.target.value)} />
      </FormField>
      <DialogFooter>
        {risk ? (
          confirmDelete ? (
            <Button
              type="button"
              variant="danger"
              className="mr-auto"
              disabled={busy}
              onClick={async () => {
                try {
                  await remove.mutateAsync(risk.id)
                  toast.success('Deleted.')
                  onOpenChange(false)
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Could not delete.')
                }
              }}
            >
              Yes, delete it
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="mr-auto text-off-track hover:bg-off-track-tint" onClick={() => setConfirmDelete(true)}>
              <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete
            </Button>
          )
        ) : null}
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={busy}>
          {risk ? 'Save' : 'Add'}
        </Button>
      </DialogFooter>
    </form>
  )
}
