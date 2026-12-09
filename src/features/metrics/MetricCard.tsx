import { History, MoreHorizontal, Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { metricsApi, useMetricSeries } from './hooks'
import { formatMetric, lastChange, num, targetStatus } from './logic'
import { MetricChart } from './MetricChart'
import type { Metric } from './types'

interface Props {
  metric: Metric
  /** Shown above the name, such as the project it belongs to. */
  context?: React.ReactNode
  mini?: boolean
  onLog: (m: Metric) => void
  onEdit?: (m: Metric) => void
  onValues?: (m: Metric) => void
  onDelete?: (m: Metric) => void
}

export function MetricCard({ metric, context, mini, onLog, onEdit, onValues, onDelete }: Props) {
  const points = useMetricSeries(metric.id)
  const update = metricsApi.useUpdate(metric.project_id)
  const latest = points[points.length - 1]?.value ?? null
  const status = targetStatus(metric, latest)
  const change = lastChange(points, metric.direction)
  const target = num(metric.target_value)

  const togglePin = () =>
    update.mutate(
      { id: metric.id, patch: { pinned: !metric.pinned } },
      {
        onSuccess: () => toast.success(metric.pinned ? 'Removed from the Dashboard.' : 'Pinned to the Dashboard.'),
        onError: (e) => toast.error(e.message),
      },
    )

  return (
    <article className="flex flex-col gap-3 rounded border border-border bg-surface p-4" aria-label={metric.name}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {context ? <p className="truncate text-[12px] text-muted">{context}</p> : null}
          <h3 className="truncate font-sans text-sm font-semibold text-ink">{metric.name}</h3>
        </div>
        <Button size="sm" variant="secondary" onClick={() => onLog(metric)} aria-label={`Log a value for ${metric.name}`}>
          <Plus aria-hidden="true" strokeWidth={1.5} /> Log
        </Button>
        {!mini ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex size-8 items-center justify-center rounded text-muted hover:bg-page hover:text-ink" aria-label={`More actions for ${metric.name}`}>
              <MoreHorizontal aria-hidden="true" strokeWidth={1.5} className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={togglePin}>
                {metric.pinned ? <PinOff aria-hidden="true" strokeWidth={1.5} /> : <Pin aria-hidden="true" strokeWidth={1.5} />}
                {metric.pinned ? 'Unpin from Dashboard' : 'Pin to Dashboard'}
              </DropdownMenuItem>
              {onValues ? (
                <DropdownMenuItem onSelect={() => onValues(metric)}>
                  <History aria-hidden="true" strokeWidth={1.5} /> Logged values
                </DropdownMenuItem>
              ) : null}
              {onEdit ? (
                <DropdownMenuItem onSelect={() => onEdit(metric)}>
                  <Pencil aria-hidden="true" strokeWidth={1.5} /> Edit
                </DropdownMenuItem>
              ) : null}
              {onDelete ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => onDelete(metric)} className="text-off-track [&_svg]:!text-off-track">
                    <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-serif text-3xl text-ink tabular-nums">{formatMetric(latest, metric.unit)}</span>
        {change && change.delta !== 0 ? (
          <span className={cn('text-[13px] font-semibold', change.good ? 'text-on-track' : 'text-off-track')}>
            {change.delta > 0 ? '▲' : '▼'} {formatMetric(Math.abs(change.delta), metric.unit)}
            <span className="sr-only">{change.good ? ' (better)' : ' (worse)'} since the previous value</span>
          </span>
        ) : null}
      </div>
      <p className="-mt-2 flex items-center gap-1.5 text-[13px] text-muted">
        {status === 'met' || status === 'not_met' ? (
          <span aria-hidden="true" className={cn('size-2 rounded-full', status === 'met' ? 'bg-strip-green' : 'bg-strip-amber')} />
        ) : null}
        {target !== null ? (
          <>
            Target {formatMetric(target, metric.unit)}
            {status === 'met' ? ', met' : status === 'not_met' ? ', not met yet' : ''}
          </>
        ) : (
          <>{metric.direction === 'up' ? 'Higher is better' : 'Lower is better'}</>
        )}
      </p>
      <MetricChart metric={metric} points={points} mini={mini} height={mini ? 64 : 180} />
    </article>
  )
}
