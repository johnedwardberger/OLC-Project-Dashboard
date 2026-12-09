import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { HealthBadge } from '@/components/HealthBadge'
import { HealthStrip } from '@/components/HealthStrip'
import { formatDate, formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import type { Milestone, Project, StatusUpdate } from '@/features/projects/types'
import { isTaskOverdue } from '@/features/tasks/logic'
import type { Task } from '@/features/tasks/types'
import { healthStrip, isStale, latestUpdates, nextMilestone, slippedMilestones } from '../logic'
import { Widget } from './Widget'
import { risksApi } from '@/features/tools/hooks'
import { isHighOpenRisk } from '@/features/tools/risks/logic'

interface Props {
  projects: Project[]
  tasks: Task[]
  milestones: Milestone[]
  updates: StatusUpdate[]
  staleDays: number
  completePhase?: string
}

const severity = { off_track: 0, at_risk: 1, on_track: 2 }

export function ProjectCards({ projects, tasks, milestones, updates, staleDays, completePhase }: Props) {
  const { data: people } = usePeople()
  // Open high-score risks, counted only where the Risks tool is on.
  const { data: risks } = risksApi.useList(null)
  const cards = useMemo(() => {
    const last = latestUpdates(updates)
    return projects
      .filter((p) => !p.archived)
      .sort((a, b) => severity[a.health] - severity[b.health] || a.name.localeCompare(b.name))
      .map((p) => {
        const ms = milestones.filter((m) => m.project_id === p.id)
        const latest = last.get(p.id)
        return {
          project: p,
          strip: healthStrip(updates.filter((u) => u.project_id === p.id)),
          latest,
          next: nextMilestone(ms),
          slipped: slippedMilestones(ms).length,
          overdue: tasks.filter((t) => t.project_id === p.id && isTaskOverdue(t)).length,
          stale: isStale(p, latest?.created_at, staleDays, new Date(), completePhase),
          highRisks: p.enabled_tools.includes('risks') ? (risks ?? []).filter((r) => r.project_id === p.id && isHighOpenRisk(r)).length : 0,
        }
      })
  }, [projects, tasks, milestones, updates, staleDays, completePhase, risks])

  return (
    <Widget
      id="w-projects"
      title="Projects"
      action={
        <Link to="/projects" className="text-[13px] font-semibold text-navy hover:underline">
          All projects
        </Link>
      }
    >
      <ul className="grid gap-3 md:grid-cols-2">
        {cards.map(({ project: p, strip, latest, next, slipped, overdue, stale, highRisks }) => (
          <li key={p.id} className="flex flex-col gap-3 rounded border border-border bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link to={`/projects/${p.id}`} className="font-serif text-[17px] leading-snug font-bold text-ink hover:text-navy hover:underline">
                  {p.name}
                </Link>
                <p className="text-[13px] text-muted">
                  {p.phase}
                  {p.lead ? ` · ${personName(people, p.lead)}` : ''}
                  {p.target_date ? ` · Target ${formatShortDate(p.target_date)}` : ''}
                </p>
              </div>
              <HealthBadge health={p.health} />
            </div>
            <HealthStrip cells={strip} />
            {stale || slipped || overdue || highRisks ? (
              <ul className="flex flex-wrap gap-1.5" aria-label="Flags">
                {stale ? <Flag tone="amber">Stale</Flag> : null}
                {slipped ? <Flag tone="amber">{slipped === 1 ? 'Slipped' : `${slipped} slipped`}</Flag> : null}
                {overdue ? <Flag tone="red">{overdue} overdue</Flag> : null}
                {highRisks ? <Flag tone="red">{highRisks === 1 ? '1 high risk' : `${highRisks} high risks`}</Flag> : null}
              </ul>
            ) : null}
            <dl className="flex flex-col gap-2 text-[13px]">
              <div>
                <dt className="label-caps">Next milestone</dt>
                <dd className="text-ink">{next ? `${next.name}, ${formatDate(next.date)}` : <span className="text-muted">None</span>}</dd>
              </div>
              <div>
                <dt className="label-caps">Latest update</dt>
                <dd>
                  {latest ? (
                    <>
                      <span className="text-muted">{formatDate(latest.created_at)}: </span>
                      <span className="line-clamp-2 inline text-ink">{latest.body}</span>
                    </>
                  ) : (
                    <span className="text-muted">No updates yet</span>
                  )}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </Widget>
  )
}

function Flag({ tone, children }: { tone: 'amber' | 'red'; children: React.ReactNode }) {
  return (
    <li
      className={cn(
        'rounded-sm border px-1.5 py-px text-[12px] font-semibold',
        tone === 'red' ? 'border-off-track/30 text-off-track' : 'border-at-risk/30 text-at-risk',
      )}
    >
      {children}
    </li>
  )
}
