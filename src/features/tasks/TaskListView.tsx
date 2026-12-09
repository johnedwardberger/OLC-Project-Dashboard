import { memo, useMemo } from 'react'
import { Initials } from '@/components/Initials'
import { Select } from '@/components/ui/select'
import { formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { BlockedFlagView } from '@/features/tracking/AlertFlags'
import { useBlockedLimit } from '@/features/tracking/alerts'
import { useIncrementalList } from '@/lib/useIncrementalList'
import { Button } from '@/components/ui/button'
import { personName, usePeople, type Person } from '@/features/people/usePeople'
import { useMilestones } from '@/features/projects/hooks'
import { TASK_STATUSES, byBoardOrder, groupBy, isTaskOverdue, statusDot } from './logic'
import { PriorityLabel } from './TaskBits'
import { useUpdateTask } from './hooks'
import type { Task, TaskStatus } from './types'

export type ListGrouping = 'status' | 'assignee' | 'milestone' | 'none'

interface Props {
  tasks: Task[]
  projectId: string
  grouping: ListGrouping
  onOpen: (t: Task) => void
}

const priorityRank = { high: 0, med: 1, low: 2 }

export function TaskListView({ tasks, projectId, grouping, onOpen }: Props) {
  const { data: people } = usePeople()
  const { data: milestones } = useMilestones(projectId)
  const update = useUpdateTask()
  const blockedLimit = useBlockedLimit()
  const persons = useMemo(() => new Map((people ?? []).map((p) => [p.id, p])), [people])
  const mutate = update.mutate

  const groups = useMemo(() => {
    const sorted = [...tasks].sort((a, b) => {
      // Open tasks by due date (soonest first), then priority; done tasks last.
      if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1
      if (a.due_date !== b.due_date) return !a.due_date ? 1 : !b.due_date ? -1 : a.due_date.localeCompare(b.due_date)
      return priorityRank[a.priority] - priorityRank[b.priority] || byBoardOrder(a, b)
    })
    switch (grouping) {
      case 'status':
        return groupBy(
          sorted,
          (t) => t.status,
          TASK_STATUSES.map((s) => ({ key: s.value, label: s.label })),
          (k) => k,
        )
      case 'assignee':
        return groupBy(
          sorted,
          (t) => t.assignee ?? '',
          [],
          (k) => (k ? personName(people, k) : 'Unassigned'),
        )
      case 'milestone':
        return groupBy(
          sorted,
          (t) => t.milestone_id ?? '',
          (milestones ?? []).map((m) => ({ key: m.id, label: m.name })),
          (k) => (k ? 'Other milestone' : 'No milestone'),
        ).filter((g) => g.items.length)
      default:
        return [{ key: 'all', label: '', items: sorted }]
    }
  }, [tasks, grouping, people, milestones])

  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label || 'Tasks'} className="flex flex-col gap-2">
          {g.label ? (
            <h3 className="label-caps flex items-center gap-2 font-sans">
              {grouping === 'status' ? <span aria-hidden="true" className={cn('size-2 rounded-full', statusDot[g.key as TaskStatus])} /> : null}
              {g.label} <span className="font-normal">({g.items.length})</span>
            </h3>
          ) : null}
          {g.items.length ? (
            <GroupTable items={g.items} onOpen={onOpen} persons={persons} blockedLimit={blockedLimit} onUpdate={mutate} />
          ) : (
            <p className="rounded border border-dashed border-border px-4 py-3 text-[13px] text-muted">Nothing here.</p>
          )}
        </section>
      ))}
    </div>
  )
}

type Update = ReturnType<typeof useUpdateTask>['mutate']

function GroupTable({
  items,
  onOpen,
  persons,
  blockedLimit,
  onUpdate,
}: {
  items: Task[]
  onOpen: (t: Task) => void
  persons: Map<string, Person>
  blockedLimit: number
  onUpdate: Update
}) {
  const { visible, hidden, showMore } = useIncrementalList(items, 60)
  return (
    <>
      <div className="relative overflow-x-auto rounded border border-border bg-surface">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="sr-only">
            <tr>
              <th scope="col">Done</th>
              <th scope="col">Task</th>
              <th scope="col">Status</th>
              <th scope="col">Priority</th>
              <th scope="col">Due</th>
              <th scope="col">Assignee</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                onOpen={onOpen}
                assignee={t.assignee ? persons.get(t.assignee) : undefined}
                blockedLimit={blockedLimit}
                onUpdate={onUpdate}
              />
            ))}
          </tbody>
        </table>
      </div>
      {hidden > 0 ? (
        <Button variant="ghost" size="sm" className="self-start text-navy" onClick={showMore}>
          Show {Math.min(hidden, 120)} more of {hidden}
        </Button>
      ) : null}
    </>
  )
}

const TaskRow = memo(function TaskRow({
  task: t,
  onOpen,
  assignee,
  blockedLimit,
  onUpdate,
}: {
  task: Task
  onOpen: (t: Task) => void
  assignee: Person | undefined
  blockedLimit: number
  onUpdate: Update
}) {
  const overdue = isTaskOverdue(t)
  const done = t.status === 'done'
  return (
    <tr className="border-b border-border last:border-0 hover:bg-page/60">
      <td className="w-10 py-2 pl-4">
        <input
          type="checkbox"
          className="size-4 accent-navy"
          checked={done}
          onChange={() => onUpdate({ id: t.id, patch: { status: done ? 'todo' : 'done' } })}
          aria-label={done ? `Reopen ${t.title}` : `Mark ${t.title} done`}
        />
      </td>
      <td className="px-3 py-2">
        <button
          type="button"
          onClick={() => onOpen(t)}
          className={cn('text-left font-semibold hover:text-navy hover:underline', done ? 'text-muted line-through' : 'text-ink')}
        >
          {t.title}
        </button>
        <BlockedFlagView task={t} limit={blockedLimit} className="ml-2 align-middle" />
      </td>
      <td className="w-36 px-3 py-2">
        <Select
          size="sm"
          aria-label={`Status of ${t.title}`}
          value={t.status}
          onChange={(e) => onUpdate({ id: t.id, patch: { status: e.target.value as TaskStatus } })}
        >
          {TASK_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </td>
      <td className="w-28 px-3 py-2">
        <PriorityLabel priority={t.priority} />
      </td>
      <td className={cn('w-28 px-3 py-2 whitespace-nowrap', overdue ? 'font-semibold text-off-track' : 'text-muted')}>
        {t.due_date ? formatShortDate(t.due_date) : '—'}
        {overdue ? <span className="sr-only"> (overdue)</span> : null}
      </td>
      <td className="w-40 px-3 py-2 pr-4">
        {t.assignee ? (
          <span className="flex items-center gap-2 text-[13px] text-ink">
            <Initials person={assignee} />
            <span aria-hidden="true">{assignee ? assignee.display_name || assignee.email : 'Former user'}</span>
          </span>
        ) : (
          <span className="text-[13px] text-muted">Unassigned</span>
        )}
      </td>
    </tr>
  )
})
