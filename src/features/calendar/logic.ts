import { addDays, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from 'date-fns'
import type { Milestone, Project } from '@/features/projects/types'
import { isOverdue } from '@/lib/milestones'
import { isTaskOverdue } from '@/features/tasks/logic'
import type { Task } from '@/features/tasks/types'

export const WEEK_STARTS_ON = 0 // Sunday, as US calendars show

/** Whole weeks covering the month (5 or 6 rows). */
export function monthGrid(cursor: Date): Date[][] {
  const first = startOfWeek(startOfMonth(cursor), { weekStartsOn: WEEK_STARTS_ON })
  const last = endOfWeek(endOfMonth(cursor), { weekStartsOn: WEEK_STARTS_ON })
  const weeks: Date[][] = []
  for (let d = first; d <= last; d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)))
  return weeks
}

export function weekDays(cursor: Date): Date[] {
  const first = startOfWeek(cursor, { weekStartsOn: WEEK_STARTS_ON })
  return Array.from({ length: 7 }, (_, i) => addDays(first, i))
}

export interface CalItem {
  kind: 'task' | 'milestone'
  id: string
  title: string
  /** yyyy-MM-dd */
  date: string
  projectId: string
  done: boolean
  overdue: boolean
  task?: Task
  milestone?: Milestone
}

/** Task due dates and milestones for active projects, sorted by date, milestones first on a day. */
export function calendarItems(tasks: Task[], milestones: Milestone[], projects: Project[], projectFilter = '', today = new Date()): CalItem[] {
  const live = new Set(projects.filter((p) => !p.archived && (!projectFilter || p.id === projectFilter)).map((p) => p.id))
  const items: CalItem[] = []
  for (const m of milestones) {
    if (!live.has(m.project_id)) continue
    items.push({ kind: 'milestone', id: m.id, title: m.name, date: m.date, projectId: m.project_id, done: m.done, overdue: isOverdue(m, today), milestone: m })
  }
  for (const t of tasks) {
    if (!live.has(t.project_id) || !t.due_date) continue
    items.push({ kind: 'task', id: t.id, title: t.title, date: t.due_date, projectId: t.project_id, done: t.status === 'done', overdue: isTaskOverdue(t, today), task: t })
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? a.title.localeCompare(b.title) : a.kind === 'milestone' ? -1 : 1))
}

export function itemsByDay(items: CalItem[]): Map<string, CalItem[]> {
  const map = new Map<string, CalItem[]>()
  for (const i of items) {
    const list = map.get(i.date)
    if (list) list.push(i)
    else map.set(i.date, [i])
  }
  return map
}

/** Muted project colors from the design palette, assigned in a stable order. */
export const PROJECT_COLORS = ['#1E2B45', '#A8874A', '#5E9C73', '#B65050', '#6B7A99', '#8A5A0B', '#2E6B45', '#9A2B2B']

export function projectColors(projects: Project[]): Map<string, string> {
  const sorted = [...projects].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
  return new Map(sorted.map((p, i) => [p.id, PROJECT_COLORS[i % PROJECT_COLORS.length]!]))
}
