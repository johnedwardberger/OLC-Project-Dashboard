import { Link } from 'react-router-dom'
import { formatDate } from '@/lib/format'
import { daysSlipped, slipLabel } from '@/lib/milestones'
import type { Project } from '@/features/projects/types'
import type { AttentionItems } from '../logic'
import { Widget } from './Widget'

export function NeedsAttention({ items, projects, staleDays, blockedDays }: { items: AttentionItems; projects: Project[]; staleDays: number; blockedDays: number }) {
  const name = (id: string) => projects.find((p) => p.id === id)?.name ?? ''
  const total = items.stale.length + items.blocked.length + items.slipped.length
  return (
    <Widget id="w-attention" title="Needs attention">
      <div className="rounded border border-border bg-surface">
        {total === 0 ? (
          <p className="px-4 py-4 text-sm text-muted">Nothing needs attention. Every project has a recent update, nothing is stuck, and no milestone has slipped.</p>
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {items.stale.length ? (
              <Group label={`No update in ${staleDays}+ days`}>
                {items.stale.map(({ project, lastUpdateAt }) => (
                  <Item key={project.id} to={`/projects/${project.id}`} title={project.name} meta={lastUpdateAt ? `Last update ${formatDate(lastUpdateAt)}` : 'No updates yet'} />
                ))}
              </Group>
            ) : null}
            {items.blocked.length ? (
              <Group label={`Blocked ${blockedDays}+ days`}>
                {items.blocked.map(({ task, days }) => (
                  <Item key={task.id} to={`/projects/${task.project_id}/tasks`} title={task.title} meta={`${name(task.project_id)} · blocked ${days} days`} />
                ))}
              </Group>
            ) : null}
            {items.slipped.length ? (
              <Group label="Slipped milestones">
                {items.slipped.map((m) => (
                  <Item
                    key={m.id}
                    to={`/projects/${m.project_id}`}
                    title={m.name}
                    meta={`${name(m.project_id)} · ${formatDate(m.date)} (${slipLabel(daysSlipped(m.original_date, m.date))})`}
                  />
                ))}
              </Group>
            ) : null}
          </div>
        )}
      </div>
    </Widget>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-3">
      <h3 className="label-caps mb-1.5 font-sans">{label}</h3>
      <ul className="flex flex-col gap-1.5">{children}</ul>
    </div>
  )
}

function Item({ to, title, meta }: { to: string; title: string; meta: string }) {
  return (
    <li className="flex flex-col">
      <Link to={to} className="text-sm font-semibold text-ink hover:text-navy hover:underline">
        {title}
      </Link>
      <span className="text-[13px] text-muted">{meta}</span>
    </li>
  )
}
