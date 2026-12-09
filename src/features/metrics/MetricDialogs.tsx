import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import { useProjects } from '@/features/projects/hooks'
import { metricValuesApi, metricsApi } from './hooks'
import { formatMetric, num, parseMetricValue } from './logic'
import type { Metric, MetricDirection } from './types'

const today = () => new Date().toLocaleDateString('en-CA')

// ---------------------------------------------------------------------------
// Define or edit a metric
// ---------------------------------------------------------------------------

interface MetricDialogProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  metric?: Metric | null
  /** Fix the new metric to this project. Leave undefined to let the person choose. */
  projectId?: string | null
}

export function MetricDialog(props: MetricDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent title={props.metric ? 'Edit metric' : 'New metric'} description={props.metric ? undefined : 'Something you measure over time, such as sign-ups, hours or cost per unit.'} className="max-w-lg">
        {props.open ? <MetricForm key={props.metric?.id ?? 'new'} {...props} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function MetricForm({ onOpenChange, metric, projectId }: MetricDialogProps) {
  const { data: projects } = useProjects()
  const create = metricsApi.useCreate(projectId ?? null)
  const update = metricsApi.useUpdate(projectId ?? null)
  const [name, setName] = useState(metric?.name ?? '')
  const [unit, setUnit] = useState(metric?.unit ?? '')
  const [target, setTarget] = useState(metric?.target_value !== null && metric?.target_value !== undefined ? String(num(metric.target_value)) : '')
  const [direction, setDirection] = useState<MetricDirection>(metric?.direction ?? 'up')
  const [scope, setScope] = useState(metric?.project_id ?? projectId ?? '')
  const [pinned, setPinned] = useState(metric?.pinned ?? false)
  const [errors, setErrors] = useState<{ name?: string; target?: string }>({})
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: typeof errors = {}
    if (!name.trim()) errs.name = 'Name the metric.'
    const t = target.trim() ? parseMetricValue(target) : null
    if (target.trim() && t === null) errs.target = 'Enter a number, or leave it blank.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const values = { name: name.trim(), unit: unit.trim(), target_value: t, direction, pinned }
    try {
      if (metric) await update.mutateAsync({ id: metric.id, patch: values })
      else await create.mutateAsync({ ...values, project_id: scope || null })
      toast.success(metric ? 'Metric saved.' : 'Metric added. Log its first value from the card.')
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="metric-name" label="Name" error={errors.name}>
        <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Volunteer hours" />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="metric-unit" label="Unit" hint="Such as hours, %, $ or people.">
          <Input value={unit} maxLength={30} onChange={(e) => setUnit(e.target.value)} />
        </FormField>
        <FormField id="metric-target" label="Target" error={errors.target}>
          <Input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Optional" />
        </FormField>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-semibold text-ink">Which way is good?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['up', 'Higher is better'],
              ['down', 'Lower is better'],
            ] as const
          ).map(([v, label]) => (
            <label
              key={v}
              className={cn(
                'cursor-pointer rounded border px-3 py-2 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-navy',
                direction === v ? 'border-navy bg-navy/5 text-ink' : 'border-border text-muted hover:bg-page',
              )}
            >
              <input type="radio" name="metric-direction" className="sr-only" checked={direction === v} onChange={() => setDirection(v)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {!metric && projectId === undefined ? (
        <FormField id="metric-scope" label="Belongs to">
          <Select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="">The whole organization</option>
            {(projects ?? [])
              .filter((p) => !p.archived)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </Select>
        </FormField>
      ) : null}
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" className="size-4 accent-navy" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
        Pin to the Dashboard
      </label>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={create.isPending || update.isPending}>
          {metric ? 'Save' : 'Add metric'}
        </Button>
      </DialogFooter>
    </form>
  )
}

// ---------------------------------------------------------------------------
// Log a value
// ---------------------------------------------------------------------------

export function LogValueDialog({ metric, onOpenChange }: { metric: Metric | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={Boolean(metric)} onOpenChange={onOpenChange}>
      <DialogContent title={metric ? `Log ${metric.name}` : 'Log a value'} className="max-w-md">
        {metric ? <LogValueForm key={metric.id} metric={metric} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function LogValueForm({ metric, onDone }: { metric: Metric; onDone: () => void }) {
  const create = metricValuesApi.useCreate(metric.project_id)
  const [date, setDate] = useState(today())
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [valueError, setValueError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const v = parseMetricValue(value)
    if (v === null) return setValueError('Enter a number.')
    try {
      await create.mutateAsync({ metric_id: metric.id, date: date || today(), value: v, note: note.trim() })
      toast.success(`Logged ${formatMetric(v, metric.unit)} for ${metric.name}.`)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div className="grid grid-cols-2 gap-3">
        <FormField id="value-value" label={metric.unit ? `Value (${metric.unit})` : 'Value'} error={valueError}>
          <Input autoFocus inputMode="decimal" value={value} onChange={(e) => (setValue(e.target.value), setValueError(undefined))} />
        </FormField>
        <FormField id="value-date" label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      </div>
      <FormField id="value-note" label="Note">
        <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={create.isPending}>
          Log value
        </Button>
      </DialogFooter>
    </form>
  )
}

// ---------------------------------------------------------------------------
// History of logged values, with delete
// ---------------------------------------------------------------------------

export function ValuesDialog({ metric, onOpenChange }: { metric: Metric | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={Boolean(metric)} onOpenChange={onOpenChange}>
      <DialogContent title={metric ? `${metric.name}: logged values` : 'Logged values'} className="max-w-lg">
        {metric ? <ValuesList metric={metric} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function ValuesList({ metric }: { metric: Metric }) {
  const { data: values } = metricValuesApi.useList(null)
  const { data: people } = usePeople()
  const remove = metricValuesApi.useRemove(metric.project_id)
  const rows = (values ?? []).filter((v) => v.metric_id === metric.id).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
  if (!rows.length) return <p className="text-sm text-muted">No values logged yet.</p>
  return (
    <div className="max-h-[60vh] overflow-y-auto rounded border border-border">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="label-caps px-3 py-2 font-sans">
              Date
            </th>
            <th scope="col" className="label-caps px-3 py-2 text-right font-sans">
              Value
            </th>
            <th scope="col" className="label-caps px-3 py-2 font-sans">
              Logged by
            </th>
            <th scope="col" className="w-10 px-2 py-2">
              <span className="sr-only">Delete</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.id} className="border-b border-border align-top last:border-0">
              <td className="px-3 py-2 whitespace-nowrap text-muted">{format(parseISO(v.date), 'MMM d, yyyy')}</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">
                {formatMetric(num(v.value), metric.unit)}
                {v.note ? <p className="text-left text-[12px] font-normal text-muted">{v.note}</p> : null}
              </td>
              <td className="px-3 py-2 text-[13px] text-muted">{personName(people, v.logged_by)}</td>
              <td className="px-2 py-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label={`Delete the value from ${format(parseISO(v.date), 'MMM d, yyyy')}`}
                  title="Delete"
                  onClick={() => remove.mutate(v.id, { onSuccess: () => toast.success('Value deleted.'), onError: (e) => toast.error(e.message) })}
                >
                  <Trash2 aria-hidden="true" strokeWidth={1.5} />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
