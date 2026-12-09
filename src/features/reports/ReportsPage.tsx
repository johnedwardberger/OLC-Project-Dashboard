import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Printer } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { HealthBadge } from '@/components/HealthBadge'
import { HealthStrip } from '@/components/HealthStrip'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { formatDate } from '@/lib/format'
import { daysSlipped } from '@/lib/milestones'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/auth-context'
import { personName, usePeople } from '@/features/people/usePeople'
import { useAllMilestones, useAllStatusUpdates, useProjects } from '@/features/projects/hooks'
import { useTasks } from '@/features/tasks/hooks'
import { useAppSettings } from '@/features/settings/useAppSettings'
import { risksApi } from '@/features/tools/hooks'
import { RiskHeatMap } from '@/features/tools/risks/RiskHeatMap'
import { levelStyles, riskLevel, sortRisks } from '@/features/tools/risks/logic'
import type { Person } from '@/features/people/usePeople'
import { buildReport, defaultRange, globalOpenRisks, isValidRange, reportTotals, UPCOMING_DAYS, type ProjectReport, type ReportRange } from './logic'

export default function ReportsPage() {
  const [range, setRange] = useState<ReportRange>(() => defaultRange())
  const projects = useProjects()
  const updates = useAllStatusUpdates()
  const milestones = useAllMilestones()
  const tasks = useTasks(null)
  const risks = risksApi.useList(null)
  const { data: settings } = useAppSettings()
  const { data: people } = usePeople()
  const { profile } = useAuth()
  const queries = [projects, updates, milestones, tasks, risks]
  const isLoading = queries.some((q) => q.isLoading)
  const error = queries.find((q) => q.error)?.error
  const completePhase = settings?.phase_names?.[settings.phase_names.length - 1]
  const valid = isValidRange(range)

  const rows = useMemo(
    () =>
      valid
        ? buildReport(
            {
              projects: projects.data ?? [],
              updates: updates.data ?? [],
              milestones: milestones.data ?? [],
              tasks: tasks.data ?? [],
              risks: risks.data ?? [],
            },
            range,
            completePhase,
          )
        : [],
    [valid, projects.data, updates.data, milestones.data, tasks.data, risks.data, range, completePhase],
  )
  const totals = reportTotals(rows)
  const openRisks = useMemo(() => globalOpenRisks(projects.data ?? [], risks.data ?? [], completePhase), [projects.data, risks.data, completePhase])
  const projectName = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? ''
  const period = valid ? `${formatDate(range.from)} to ${formatDate(range.to)}` : ''

  return (
    <div className="report mx-auto flex max-w-5xl flex-col gap-8">
      <div className="print:hidden">
        <PageHeader
          title="Weekly status report"
          subtitle="Every active project: health, the latest update, milestones, risks and overdue tasks."
          actions={
            <Button onClick={() => window.print()} disabled={!valid || isLoading}>
              <Printer aria-hidden="true" strokeWidth={1.5} /> Print / Save as PDF
            </Button>
          }
        />
        <fieldset className="flex flex-wrap items-end gap-3">
          <legend className="sr-only">Report period</legend>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">
            From
            <Input type="date" value={range.from} max={range.to} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} className="w-44" />
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">
            To
            <Input type="date" value={range.to} min={range.from} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} className="w-44" />
          </label>
          <Button variant="secondary" onClick={() => setRange(defaultRange())}>
            Last 7 days
          </Button>
        </fieldset>
        {!valid ? (
          <Alert tone="error" className="mt-3">
            Choose a start date on or before the end date.
          </Alert>
        ) : null}
      </div>

      {/* Letterhead: only on paper. */}
      <header className="hidden border-b-2 border-brass pb-4 print:block">
        <p className="label-caps">{settings?.workspace_name ?? 'OLC Project Dashboard'}</p>
        <h1 className="mt-1 font-serif text-[26pt] leading-tight text-ink">Weekly status report</h1>
        <p className="mt-1 text-[10pt] text-muted">
          {period}. Prepared {formatDate(new Date())}
          {profile ? ` by ${profile.display_name || profile.email}` : ''}.
        </p>
      </header>

      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading report">
          <Skeleton className="h-20" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : valid ? (
        <>
          <section aria-labelledby="summary-heading" className="flex flex-col gap-3">
            <h2 id="summary-heading" className="font-serif text-lg font-bold">
              Summary <span className="font-sans text-sm font-normal text-muted print:hidden">· {period}</span>
            </h2>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border border-border bg-border sm:grid-cols-5 print:grid-cols-5">
              <Total label="Active projects" value={totals.projects} detail={`${totals.onTrack} on track, ${totals.atRisk} at risk, ${totals.offTrack} off track`} />
              <Total label="Milestones completed" value={totals.completedMilestones} detail="in this period" />
              <Total label="Slipped milestones" value={totals.slippedMilestones} detail="open and later than planned" />
              <Total label="Overdue tasks" value={totals.overdueTasks} detail="past their due date" />
              <Total label="High open risks" value={totals.highRisks} detail="score 15 or more" className="col-span-2 sm:col-span-1 print:col-span-1" />
            </dl>
          </section>

          <section aria-labelledby="risk-heading" className="flex flex-col gap-3 break-inside-avoid">
            <h2 id="risk-heading" className="font-serif text-lg font-bold">
              Risks across projects
            </h2>
            {openRisks.length ? (
              <div className="grid gap-6 rounded border border-border bg-surface p-5 md:grid-cols-[minmax(0,320px)_1fr] print:grid-cols-[260px_1fr]">
                <RiskHeatMap risks={openRisks} compact caption="Open risks by likelihood and impact" />
                <div className="flex flex-col gap-2">
                  <p className="label-caps">Highest open risks</p>
                  <ul className="flex flex-col">
                    {sortRisks(openRisks)
                      .slice(0, 6)
                      .map((r) => (
                        <li key={r.id} className="flex items-baseline gap-3 border-b border-border py-2 last:border-0">
                          <RiskScore score={r.score} />
                          <span className="min-w-0 flex-1 text-sm text-ink">
                            {r.title} <span className="text-muted">· {projectName(r.project_id)}</span>
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted">No open risks on active projects that use the Risks tool.</p>
            )}
          </section>

          <section aria-labelledby="projects-heading" className="flex flex-col gap-4">
            <h2 id="projects-heading" className="font-serif text-lg font-bold print:break-before-page">
              Projects
            </h2>
            {rows.length ? (
              rows.map((r) => <ProjectSection key={r.project.id} row={r} people={people} />)
            ) : (
              <p className="text-sm text-muted">
                No active projects. Archived projects and projects in the {completePhase ?? 'final'} phase are left out.
              </p>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}

function Total({ label, value, detail, className }: { label: string; value: number; detail: string; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1 bg-surface px-4 py-3', className)}>
      <dt className="label-caps">{label}</dt>
      <dd className="font-serif text-2xl text-ink tabular-nums">{value}</dd>
      <dd className="text-[12px] text-muted">{detail}</dd>
    </div>
  )
}

function RiskScore({ score }: { score: number }) {
  const s = levelStyles[riskLevel(score)]
  return (
    <span className={cn('inline-flex w-10 shrink-0 items-center gap-1.5 text-sm font-semibold tabular-nums', s.text)}>
      <span aria-hidden="true" className={cn('size-2 rounded-full', s.dot)} />
      {score}
      <span className="sr-only">({s.label} score)</span>
    </span>
  )
}

function ProjectSection({ row, people }: { row: ProjectReport; people: Person[] | undefined }) {
  const { project: p } = row
  const today = new Date().toISOString().slice(0, 10)
  return (
    <article aria-labelledby={`rp-${p.id}`} className="flex flex-col gap-4 rounded border border-border bg-surface p-5 break-inside-avoid print:rounded-none print:border-x-0 print:border-b-0 print:px-0">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={`rp-${p.id}`} className="font-serif text-xl text-ink">
            <Link to={`/projects/${p.id}`} className="hover:underline print:no-underline">
              {p.name}
            </Link>
          </h3>
          <p className="text-[13px] text-muted">
            {p.phase} · {p.lead ? personName(people, p.lead) : 'No lead'}
            {p.target_date ? ` · Target ${formatDate(p.target_date)}` : ''}
            {p.client ? ` · ${p.client}` : ''}
          </p>
        </div>
        <HealthBadge health={p.health} />
      </header>
      <div className="flex flex-col gap-1.5">
        <p className="label-caps">Health, last 12 weeks</p>
        <HealthStrip cells={row.strip} className="max-w-md" />
      </div>
      <div className="flex flex-col gap-1">
        <p className="label-caps">Latest update</p>
        {row.latest ? (
          <>
            <p className="text-[13px] text-muted">
              {formatDate(row.latest.created_at)}
              {row.latestInRange ? '' : ' (before this period)'}
            </p>
            <p className="text-sm whitespace-pre-wrap text-ink">{row.latest.body}</p>
          </>
        ) : (
          <p className="text-sm text-muted">No status updates yet.</p>
        )}
      </div>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 print:grid-cols-2">
        <ItemList title="Milestones completed" empty="None in this period.">
          {row.completed.map((m) => (
            <li key={m.id}>
              {m.name} <span className="text-muted">· {formatDate(m.done_at ?? m.date)}</span>
            </li>
          ))}
        </ItemList>
        <ItemList title={`Due in the next ${UPCOMING_DAYS} days`} empty="None due.">
          {row.upcoming.map((m) => (
            <li key={m.id}>
              {m.name} <span className={m.date < today ? 'font-semibold text-off-track' : 'text-muted'}>· {formatDate(m.date)}{m.date < today ? ' (overdue)' : ''}</span>
            </li>
          ))}
        </ItemList>
        <ItemList title="Slipped milestones" empty="None.">
          {row.slipped.map((m) => (
            <li key={m.id}>
              {m.name}{' '}
              <span className="text-muted">
                · {formatDate(m.original_date)} → {formatDate(m.date)} (+{daysSlipped(m.original_date, m.date)} days)
              </span>
            </li>
          ))}
        </ItemList>
        <ItemList title="Overdue tasks" empty="None.">
          {row.overdueTasks.map((t) => (
            <li key={t.id}>
              {t.title}{' '}
              <span className="text-muted">
                · due {formatDate(t.due_date ?? '')}
                {t.assignee ? ` · ${personName(people, t.assignee)}` : ''}
              </span>
            </li>
          ))}
        </ItemList>
        {row.openRisks ? (
          <ItemList title="Open risks" empty="None." className="sm:col-span-2 print:col-span-2">
            {row.openRisks.slice(0, 5).map((r) => (
              <li key={r.id} className="flex items-baseline gap-2">
                <RiskScore score={r.score} />
                <span>
                  {r.title}
                  {r.mitigation ? <span className="text-muted"> · {r.mitigation}</span> : null}
                </span>
              </li>
            ))}
          </ItemList>
        ) : null}
      </div>
    </article>
  )
}

function ItemList({ title, empty, children, className }: { title: string; empty: string; children: React.ReactNode[]; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <p className="label-caps">
        {title} <span className="tabular-nums">({children.length})</span>
      </p>
      {children.length ? <ul className="flex flex-col gap-1 text-sm text-ink">{children}</ul> : <p className="text-sm text-muted">{empty}</p>}
    </div>
  )
}
