import { useMemo, useState } from 'react'
import { AlertTriangle, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/EmptyState'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import { risksApi } from '../hooks'
import type { Risk } from '../types'
import { IMPACT_LABELS, LIKELIHOOD_LABELS, defaultRiskFilters, filterRisks, levelStyles, riskLevel, sortRisks, type RiskFilters } from './logic'
import { RiskHeatMap } from './RiskHeatMap'
import { RiskDialog } from './RiskDialog'

export function RisksTab({ projectId }: { projectId: string }) {
  const { data: risks, isLoading, error } = risksApi.useList(projectId)
  const { data: people } = usePeople()
  const [filters, setFilters] = useState<RiskFilters>(defaultRiskFilters)
  const [editing, setEditing] = useState<Risk | null>(null)
  const [creating, setCreating] = useState(false)

  const all = useMemo(() => sortRisks(risks ?? []), [risks])
  // The heat map counts risks matching the status and type filters, so a cell click narrows what you see.
  const forMap = useMemo(() => filterRisks(all, { ...filters, cell: null }), [all, filters])
  const visible = useMemo(() => filterRisks(all, filters), [all, filters])
  const openCount = all.filter((r) => r.status === 'open').length

  if (isLoading) return <Skeleton className="h-80" aria-label="Loading risks" />
  if (error) return <Alert tone="error">{error.message}</Alert>

  const dialog = (
    <RiskDialog
      projectId={projectId}
      open={creating || Boolean(editing)}
      onOpenChange={(o) => {
        if (!o) {
          setCreating(false)
          setEditing(null)
        }
      }}
      risk={editing}
      initialCell={filters.cell}
    />
  )

  if (!all.length) {
    return (
      <>
        <EmptyState
          icon={AlertTriangle}
          title="No risks or issues yet"
          description="Log what could go wrong, how likely it is and how much it would hurt. The heat map shows where to focus."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" strokeWidth={1.5} /> Add a risk
            </Button>
          }
        />
        {dialog}
      </>
    )
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-labelledby="risks-heading" className="order-2 flex min-w-0 flex-col gap-3 lg:order-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="risks-heading" className="label-caps mr-auto font-sans">
            {openCount} open {openCount === 1 ? 'item' : 'items'}
          </h2>
          <Select
            size="sm"
            aria-label="Status"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value as RiskFilters['status'] }))}
          >
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="all">Open and closed</option>
          </Select>
          <Select
            size="sm"
            aria-label="Type"
            value={filters.type}
            onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value as RiskFilters['type'] }))}
          >
            <option value="all">Risks and issues</option>
            <option value="risk">Risks only</option>
            <option value="issue">Issues only</option>
          </Select>
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" strokeWidth={1.5} /> Add
          </Button>
        </div>
        {filters.cell ? (
          <p className="flex items-center gap-2 text-[13px] text-muted">
            Showing likelihood {filters.cell.likelihood} ({LIKELIHOOD_LABELS[filters.cell.likelihood - 1]}), impact {filters.cell.impact} (
            {IMPACT_LABELS[filters.cell.impact - 1]}).
            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...f, cell: null }))}
              className="inline-flex items-center gap-1 font-semibold text-navy underline underline-offset-2"
            >
              <X aria-hidden="true" strokeWidth={1.5} className="size-3.5" /> Clear
            </button>
          </p>
        ) : null}
        {visible.length ? (
          <div className="relative overflow-x-auto rounded border border-border bg-surface">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="label-caps w-20 px-4 py-2.5 font-sans">
                    Score
                  </th>
                  <th scope="col" className="label-caps px-3 py-2.5 font-sans">
                    Risk or issue
                  </th>
                  <th scope="col" className="label-caps w-24 px-3 py-2.5 font-sans">
                    L × I
                  </th>
                  <th scope="col" className="label-caps w-36 px-3 py-2.5 font-sans">
                    Owner
                  </th>
                  <th scope="col" className="label-caps w-20 px-3 py-2.5 pr-4 font-sans">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const s = levelStyles[riskLevel(r.score)]
                  const closed = r.status === 'closed'
                  return (
                    <tr key={r.id} className="border-b border-border align-top last:border-0 hover:bg-page/60">
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 font-semibold tabular-nums', closed ? 'text-muted' : s.text)}>
                          <span aria-hidden="true" className={cn('size-2 rounded-full', closed ? 'bg-strip-none' : s.dot)} />
                          {r.score}
                          <span className="sr-only">({s.label})</span>
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setEditing(r)}
                          className={cn('text-left font-semibold hover:text-navy hover:underline', closed ? 'text-muted line-through' : 'text-ink')}
                        >
                          {r.title}
                        </button>
                        <span className="ml-2 rounded-sm border border-border px-1.5 py-px text-[11px] text-muted uppercase">{r.type}</span>
                        {r.mitigation ? <p className="mt-1 line-clamp-2 text-[13px] text-muted">{r.mitigation}</p> : null}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-muted tabular-nums">
                        {r.likelihood} × {r.impact}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-ink">{r.owner ? personName(people, r.owner) : <span className="text-muted">None</span>}</td>
                      <td className="px-3 py-3 pr-4 text-[13px] text-muted capitalize">{r.status}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded border border-dashed border-border px-4 py-6 text-center text-sm text-muted">Nothing matches these filters.</p>
        )}
      </section>
      <aside className="order-1 rounded border border-border bg-surface p-4 lg:order-2">
        <RiskHeatMap
          risks={forMap}
          selected={filters.cell}
          onSelect={(cell) => setFilters((f) => ({ ...f, cell }))}
          caption={filters.status === 'closed' ? 'Closed items' : filters.status === 'all' ? 'All items' : 'Open items'}
        />
        <p className="mt-3 text-[12px] text-muted">Click a square to show only the items in it.</p>
      </aside>
      {dialog}
    </div>
  )
}
