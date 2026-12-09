import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/EmptyState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAppSettings } from '@/features/settings/useAppSettings'
import { budgetApi } from '../hooks'
import type { BudgetItem } from '../types'
import { amount, budgetTotals, byCategory, cumulativeSpend, moneyFormatter, parseAmount, undatedSpendCount } from './logic'
import { CumulativeSpendChart, PlannedVsActualChart } from './BudgetCharts'

export default function BudgetTab({ projectId }: { projectId: string }) {
  const { data: items, isLoading, error } = budgetApi.useList(projectId)
  const { data: settings } = useAppSettings()
  const remove = budgetApi.useRemove(projectId)
  const [editing, setEditing] = useState<BudgetItem | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<BudgetItem | null>(null)
  const currency = settings?.currency ?? 'USD'
  const money = useMemo(() => moneyFormatter(currency), [currency])
  const compactMoney = useMemo(() => moneyFormatter(currency, true), [currency])
  const fmt = (n: number) => money.format(n)
  const compact = (n: number) => compactMoney.format(n)

  const list = useMemo(() => items ?? [], [items])
  const totals = useMemo(() => budgetTotals(list), [list])
  const categories = useMemo(() => byCategory(list), [list])
  const points = useMemo(() => cumulativeSpend(list), [list])

  if (isLoading) return <Skeleton className="h-80" aria-label="Loading budget" />
  if (error) return <Alert tone="error">{error.message}</Alert>

  const dialog = (
    <BudgetItemDialog
      projectId={projectId}
      item={editing}
      categories={categories.map((c) => c.category)}
      open={creating || Boolean(editing)}
      onOpenChange={(o) => {
        if (!o) {
          setCreating(false)
          setEditing(null)
        }
      }}
    />
  )

  if (!list.length) {
    return (
      <>
        <EmptyState
          icon={Wallet}
          title="No budget yet"
          description="Add line items with planned and actual amounts. Totals, variance and charts follow."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" strokeWidth={1.5} /> Add a line item
            </Button>
          }
        />
        {dialog}
      </>
    )
  }

  const over = totals.variance < 0
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Planned">{fmt(totals.planned)}</Tile>
        <Tile label="Actual">{fmt(totals.actual)}</Tile>
        <Tile label={over ? 'Over budget' : 'Remaining'}>
          <span className={cn('inline-flex items-center gap-2', over ? 'text-off-track' : 'text-on-track')}>
            <span aria-hidden="true" className={cn('size-2 rounded-full', over ? 'bg-strip-red' : 'bg-strip-green')} />
            {fmt(Math.abs(totals.variance))}
          </span>
        </Tile>
        <Tile label="Spent">{totals.spentPct === null ? '—' : `${Math.round(totals.spentPct * 100)}%`}</Tile>
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <PlannedVsActualChart rows={categories} fmt={fmt} compact={compact} />
        <CumulativeSpendChart points={points} budget={totals.planned} fmt={fmt} compact={compact} undated={undatedSpendCount(list)} />
      </div>

      <section aria-labelledby="budget-items-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="budget-items-heading" className="label-caps font-sans">
            {list.length} line {list.length === 1 ? 'item' : 'items'}
          </h2>
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" strokeWidth={1.5} /> Add a line item
          </Button>
        </div>
        <div className="relative overflow-x-auto rounded border border-border bg-surface">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="label-caps px-4 py-2.5 font-sans">
                  Item
                </th>
                <th scope="col" className="label-caps w-28 px-3 py-2.5 font-sans">
                  Date
                </th>
                <th scope="col" className="label-caps w-32 px-3 py-2.5 text-right font-sans">
                  Planned
                </th>
                <th scope="col" className="label-caps w-32 px-3 py-2.5 text-right font-sans">
                  Actual
                </th>
                <th scope="col" className="label-caps w-32 px-3 py-2.5 text-right font-sans">
                  Variance
                </th>
                <th scope="col" className="w-20 px-3 py-2.5 pr-4">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((i) => {
                const v = amount(i.planned_amount) - amount(i.actual_amount)
                return (
                  <tr key={i.id} className="border-b border-border last:border-0 hover:bg-page/60">
                    <td className="px-4 py-2.5">
                      <span className="font-semibold text-ink">{i.description || i.category}</span>
                      {i.description ? <span className="ml-2 text-[13px] text-muted">{i.category}</span> : null}
                    </td>
                    <td className="px-3 py-2.5 text-muted">{formatShortDate(i.date) || '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmt(amount(i.planned_amount))}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmt(amount(i.actual_amount))}</td>
                    <td className={cn('px-3 py-2.5 text-right tabular-nums', v < 0 ? 'font-semibold text-off-track' : 'text-muted')}>
                      {v < 0 ? `−${fmt(-v)}` : fmt(v)}
                      {v < 0 ? <span className="sr-only"> over</span> : null}
                    </td>
                    <td className="px-3 py-1.5 pr-4">
                      <span className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${i.description || i.category}`} title="Edit" onClick={() => setEditing(i)}>
                          <Pencil aria-hidden="true" strokeWidth={1.5} />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" aria-label={`Delete ${i.description || i.category}`} title="Delete" onClick={() => setDeleting(i)}>
                          <Trash2 aria-hidden="true" strokeWidth={1.5} />
                        </Button>
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border font-semibold">
                <th scope="row" colSpan={2} className="px-4 py-2.5 text-left">
                  Total
                </th>
                <td className="px-3 py-2.5 text-right tabular-nums">{fmt(totals.planned)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{fmt(totals.actual)}</td>
                <td className={cn('px-3 py-2.5 text-right tabular-nums', over ? 'text-off-track' : 'text-on-track')}>
                  {over ? `−${fmt(-totals.variance)}` : fmt(totals.variance)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="text-[12px] text-muted">Variance is planned minus actual. A negative number means over budget.</p>
      </section>
      {dialog}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this line item?"
        description="It is removed from the budget and the charts. It can't be undone."
        confirmLabel="Delete line item"
        onConfirm={async () => {
          if (!deleting) return
          await remove.mutateAsync(deleting.id)
          toast.success('Line item deleted.')
          setDeleting(null)
        }}
      />
    </div>
  )
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded border border-border bg-surface px-4 py-3">
      <dt className="label-caps">{label}</dt>
      <dd className="font-serif text-xl text-ink tabular-nums sm:text-2xl">{children}</dd>
    </div>
  )
}

interface DialogProps {
  projectId: string
  item: BudgetItem | null
  categories: string[]
  open: boolean
  onOpenChange: (o: boolean) => void
}

function BudgetItemDialog(props: DialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent title={props.item ? 'Edit line item' : 'Add a line item'} className="max-w-lg">
        {props.open ? <BudgetItemForm key={props.item?.id ?? 'new'} {...props} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function BudgetItemForm({ projectId, item, categories, onOpenChange }: DialogProps) {
  const create = budgetApi.useCreate(projectId)
  const update = budgetApi.useUpdate(projectId)
  const [category, setCategory] = useState(item?.category ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [planned, setPlanned] = useState(item ? String(amount(item.planned_amount)) : '')
  const [actual, setActual] = useState(item ? String(amount(item.actual_amount)) : '')
  const [date, setDate] = useState(item?.date ?? '')
  const [errors, setErrors] = useState<{ planned?: string; actual?: string }>({})
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const p = parseAmount(planned)
    const a = parseAmount(actual)
    const errs: typeof errors = {}
    if (p === null) errs.planned = 'Enter an amount such as 1200 or 1,200.50.'
    if (a === null) errs.actual = 'Enter an amount such as 1200 or 1,200.50.'
    setErrors(errs)
    if (p === null || a === null) return
    const values = { category: category.trim() || 'General', description: description.trim(), planned_amount: p, actual_amount: a, date: date || null }
    try {
      if (item) await update.mutateAsync({ id: item.id, patch: values })
      else await create.mutateAsync({ project_id: projectId, ...values })
      toast.success(item ? 'Line item saved.' : 'Line item added.')
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div className="grid grid-cols-2 gap-3">
        <FormField id="budget-category" label="Category">
          <Input value={category} maxLength={100} list="budget-categories" placeholder="General" onChange={(e) => setCategory(e.target.value)} />
        </FormField>
        <FormField id="budget-date" label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      </div>
      <datalist id="budget-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <FormField id="budget-description" label="Description">
        <Input value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} placeholder="What it's for" />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="budget-planned" label="Planned" error={errors.planned}>
          <Input inputMode="decimal" value={planned} placeholder="0.00" onChange={(e) => setPlanned(e.target.value)} />
        </FormField>
        <FormField id="budget-actual" label="Actual" error={errors.actual} hint="Leave at 0 until money is spent.">
          <Input inputMode="decimal" value={actual} placeholder="0.00" onChange={(e) => setActual(e.target.value)} />
        </FormField>
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={create.isPending || update.isPending}>
          {item ? 'Save' : 'Add'}
        </Button>
      </DialogFooter>
    </form>
  )
}
