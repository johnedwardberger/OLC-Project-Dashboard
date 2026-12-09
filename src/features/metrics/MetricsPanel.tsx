import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Gauge, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { useProjects } from '@/features/projects/hooks'
import { metricsApi } from './hooks'
import { MetricCard } from './MetricCard'
import { LogValueDialog, MetricDialog, ValuesDialog } from './MetricDialogs'
import type { Metric } from './types'

/** Dialog state shared by every place that shows metric cards. */
function useMetricActions(projectId: string | null) {
  const remove = metricsApi.useRemove(projectId)
  const [logging, setLogging] = useState<Metric | null>(null)
  const [editing, setEditing] = useState<Metric | null>(null)
  const [viewing, setViewing] = useState<Metric | null>(null)
  const [deleting, setDeleting] = useState<Metric | null>(null)
  const handlers = { onLog: setLogging, onEdit: setEditing, onValues: setViewing, onDelete: setDeleting }
  const dialogs = (
    <>
      <LogValueDialog metric={logging} onOpenChange={(o) => !o && setLogging(null)} />
      <MetricDialog metric={editing} open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)} />
      <ValuesDialog metric={viewing} onOpenChange={(o) => !o && setViewing(null)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete the metric “${deleting?.name ?? ''}”?`}
        description="All of its logged values are deleted too. It can't be undone."
        confirmLabel="Delete metric"
        onConfirm={async () => {
          if (!deleting) return
          await remove.mutateAsync(deleting.id)
          toast.success('Metric deleted.')
          setDeleting(null)
        }}
      />
    </>
  )
  return { handlers, dialogs, setLogging }
}

/** A project's metrics, on its Overview. */
export function ProjectMetricsSection({ projectId }: { projectId: string }) {
  const { data: metrics, isLoading, error } = metricsApi.useList(projectId)
  const { handlers, dialogs } = useMetricActions(projectId)
  const [creating, setCreating] = useState(false)

  return (
    <section aria-labelledby="metrics-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="metrics-heading" className="font-serif text-lg font-bold">
          Metrics
        </h2>
        <Button variant="secondary" size="sm" onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" strokeWidth={1.5} /> Add metric
        </Button>
      </div>
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? (
        <Skeleton className="h-40" />
      ) : metrics?.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {metrics.map((m) => (
            <MetricCard key={m.id} metric={m} {...handlers} />
          ))}
        </div>
      ) : (
        <p className="rounded border border-border bg-surface px-5 py-4 text-sm text-muted">
          No metrics yet. Track a number that matters to this project, such as sign-ups or cost, and see it against a target.
        </p>
      )}
      <MetricDialog open={creating} onOpenChange={setCreating} projectId={projectId} />
      {dialogs}
    </section>
  )
}

/** Every metric, global ones first, then by project. Reached from the Dashboard. */
export default function MetricsPage() {
  const { data: metrics, isLoading, error } = metricsApi.useList(null)
  const { data: projects } = useProjects()
  const { handlers, dialogs } = useMetricActions(null)
  const [creating, setCreating] = useState(false)

  const groups = useMemo(() => {
    const list = metrics ?? []
    const byProject = new Map<string, Metric[]>()
    for (const m of list) if (m.project_id) byProject.set(m.project_id, [...(byProject.get(m.project_id) ?? []), m])
    const named = [...byProject.entries()]
      .map(([id, ms]) => ({ id, name: projects?.find((p) => p.id === id)?.name ?? 'Project', metrics: ms }))
      .sort((a, b) => a.name.localeCompare(b.name))
    return { global: list.filter((m) => !m.project_id), projects: named }
  }, [metrics, projects])

  return (
    <>
      <PageHeader
        title="Metrics"
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" strokeWidth={1.5} /> New metric
          </Button>
        }
      />
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : !metrics?.length ? (
        <EmptyState
          icon={Gauge}
          title="No metrics yet"
          description="Track the numbers that matter, for the whole organization or one project, and pin the important ones to the Dashboard."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" strokeWidth={1.5} /> New metric
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-8">
          {groups.global.length ? (
            <section aria-labelledby="global-metrics" className="flex flex-col gap-3">
              <h2 id="global-metrics" className="font-serif text-lg font-bold">
                Organization
              </h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {groups.global.map((m) => (
                  <MetricCard key={m.id} metric={m} {...handlers} />
                ))}
              </div>
            </section>
          ) : null}
          {groups.projects.map((g) => (
            <section key={g.id} aria-labelledby={`metrics-${g.id}`} className="flex flex-col gap-3">
              <h2 id={`metrics-${g.id}`} className="font-serif text-lg font-bold">
                <Link to={`/projects/${g.id}`} className="hover:text-navy hover:underline">
                  {g.name}
                </Link>
              </h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {g.metrics.map((m) => (
                  <MetricCard key={m.id} metric={m} {...handlers} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      <MetricDialog open={creating} onOpenChange={setCreating} />
      {dialogs}
    </>
  )
}

/** Pinned metrics as small cards, for the Dashboard. */
export function PinnedMetrics() {
  const { data: metrics, isLoading } = metricsApi.useList(null)
  const { data: projects } = useProjects()
  const { dialogs, setLogging } = useMetricActions(null)
  const pinned = (metrics ?? []).filter((m) => m.pinned)

  if (isLoading) return <Skeleton className="h-32" />
  return (
    <>
      {pinned.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {pinned.map((m) => (
            <MetricCard
              key={m.id}
              metric={m}
              mini
              context={m.project_id ? (projects?.find((p) => p.id === m.project_id)?.name ?? 'Project') : 'Organization'}
              onLog={setLogging}
            />
          ))}
        </div>
      ) : (
        <p className="rounded border border-border bg-surface px-4 py-4 text-sm text-muted">
          Pin a metric to keep an eye on it here.{' '}
          <Link to="/metrics" className="font-semibold text-navy hover:underline">
            Go to Metrics
          </Link>
        </p>
      )}
      {dialogs}
    </>
  )
}
