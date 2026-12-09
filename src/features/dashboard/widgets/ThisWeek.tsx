import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CheckSquare, Flag } from 'lucide-react'
import { formatShortDate } from '@/lib/format'
import { isOverdue } from '@/lib/milestones'
import { cn } from '@/lib/utils'
import type { Milestone, Project } from '@/features/projects/types'
import { isTaskOverdue } from '@/features/tasks/logic'
import type { Task } from '@/features/tasks/types'
import { dueWithin } from '../logic'
import { Widget } from './Widget'

interface Entry {
  kind: 'task' | 'milestone'
  id: string
  title: string
  date: string
  projectId: string
  overdue: boolean
}

export function ThisWeek({ projects, tasks, milestones }: { projects: Project[]; tasks: Task[]; milestones: Milestone[] }) {
  const entries = useMemo(() => {
    const live = new Map(projects.filter((p) => !p.archived).map((p) => [p.id, p]))
    const list: Entry[] = []
    for (const t of tasks) {
      if (!live.has(t.project_id) || t.status === 'done' || !t.due_date) continue
      const overdue = isTaskOverdue(t)
      if (overdue || dueWithin(t.due_date, 7)) list.push({ kind: 'task', id: t.id, title: t.title, date: t.due_date, projectId: t.project_id, overdue })
    }
    for (const m of milestones) {
      if (!live.has(m.project_id) || m.done) continue
      const overdue = isOverdue(m)
      if (overdue || dueWithin(m.date, 7)) list.push({ kind: 'milestone', id: m.id, title: m.name, date: m.date, projectId: m.project_id, overdue })
    }
    return list.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
  }, [projects, tasks, milestones])
  const name = (id: string) => projects.find((p) => p.id === id)?.name ?? ''

  return (
    <Widget id="w-week" title="This week">
      <div className="rounded border border-border bg-surface">
        {entries.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted">Nothing due in the next 7 days, and nothing overdue.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {entries.slice(0, 15).map((e) => {
              const Icon = e.kind === 'task' ? CheckSquare : Flag
              return (
                <li key={`${e.kind}-${e.id}`} className="flex items-start gap-3 px-4 py-2.5">
                  <Icon aria-hidden="true" strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={e.kind === 'task' ? `/projects/${e.projectId}/tasks` : `/projects/${e.projectId}`}
                      className="text-sm font-semibold text-ink hover:text-navy hover:underline"
                    >
                      <span className="sr-only">{e.kind === 'task' ? 'Task: ' : 'Milestone: '}</span>
                      {e.title}
                    </Link>
                    <p className="truncate text-[13px] text-muted">{name(e.projectId)}</p>
                  </div>
                  <span className={cn('text-[13px] whitespace-nowrap', e.overdue ? 'font-semibold text-off-track' : 'text-muted')}>
                    {e.overdue ? 'Overdue · ' : ''}
                    {formatShortDate(e.date)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {entries.length > 15 ? <p className="border-t border-border px-4 py-2 text-[13px] text-muted">And {entries.length - 15} more.</p> : null}
      </div>
    </Widget>
  )
}
