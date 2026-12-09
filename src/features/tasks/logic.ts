import { isValid, parseISO, startOfDay } from 'date-fns'
import type { Task, TaskPriority, TaskStatus } from './types'

export const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'Doing' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'done', label: 'Done' },
]

export const PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'med', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

export const statusLabel = (s: TaskStatus) => TASK_STATUSES.find((x) => x.value === s)?.label ?? s
export const priorityLabel = (p: TaskPriority) => PRIORITIES.find((x) => x.value === p)?.label ?? p

/** A sort_order value that places an item between two neighbours (either may be missing). */
export function positionBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return 1000
  if (before === undefined) return (after as number) - 1000
  if (after === undefined) return before + 1000
  return (before + after) / 2
}

/** The sort_order for dropping an item at `index` in a column (the column must not include the item). */
export function orderAt(column: Pick<Task, 'sort_order'>[], index: number): number {
  const i = Math.max(0, Math.min(index, column.length))
  return positionBetween(column[i - 1]?.sort_order, column[i]?.sort_order)
}

export function byBoardOrder(a: Task, b: Task): number {
  return a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
}

export function isTaskOverdue(t: Pick<Task, 'due_date' | 'status'>, today: Date = new Date()): boolean {
  if (t.status === 'done' || !t.due_date) return false
  const d = parseISO(t.due_date)
  return isValid(d) && d < startOfDay(today)
}

export interface TaskFilters {
  search: string
  /** '' = anyone, 'none' = unassigned, otherwise a person id */
  assignee: string
  project: string
  priority: '' | TaskPriority
  status: '' | TaskStatus
}

export const emptyTaskFilters: TaskFilters = { search: '', assignee: '', project: '', priority: '', status: '' }

export function filterTasks(tasks: Task[], f: TaskFilters): Task[] {
  const q = f.search.trim().toLowerCase()
  return tasks.filter((t) => {
    if (f.project && t.project_id !== f.project) return false
    if (f.assignee === 'none' ? t.assignee !== null : f.assignee && t.assignee !== f.assignee) return false
    if (f.priority && t.priority !== f.priority) return false
    if (f.status && t.status !== f.status) return false
    if (q && !`${t.title} ${t.description}`.toLowerCase().includes(q)) return false
    return true
  })
}

export function taskFilterCount(f: TaskFilters): number {
  return [f.search.trim(), f.assignee, f.project, f.priority, f.status].filter(Boolean).length
}

export interface Group<T> {
  key: string
  label: string
  items: T[]
}

/** Group in a stable order; keys with no items are kept only when listed in `order`. */
export function groupBy<T>(items: T[], keyOf: (t: T) => string, order: { key: string; label: string }[], labelOf: (key: string) => string): Group<T>[] {
  const map = new Map<string, T[]>()
  for (const o of order) map.set(o.key, [])
  for (const t of items) {
    const k = keyOf(t)
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(t)
  }
  return [...map.entries()].map(([key, list]) => ({
    key,
    label: order.find((o) => o.key === key)?.label ?? labelOf(key),
    items: list,
  }))
}

/** Column dots on boards and list headings. */
export const statusDot: Record<TaskStatus, string> = {
  todo: 'bg-strip-none',
  doing: 'bg-navy',
  blocked: 'bg-strip-red',
  done: 'bg-strip-green',
}
