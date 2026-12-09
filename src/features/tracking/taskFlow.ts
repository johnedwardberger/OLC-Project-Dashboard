import { addWeeks, format, isValid, parseISO, startOfWeek } from 'date-fns'
import type { Task } from '@/features/tasks/types'

export interface FlowWeek {
  /** Monday of the week, yyyy-MM-dd. */
  week: string
  label: string
  opened: number
  completed: number
}

const monday = (d: Date) => startOfWeek(d, { weekStartsOn: 1 })

/** Tasks opened and completed in each of the last `weeks` weeks (Monday to Sunday), oldest first. */
export function taskFlow(tasks: Pick<Task, 'created_at' | 'completed_at' | 'status'>[], now: Date = new Date(), weeks = 12): FlowWeek[] {
  const first = addWeeks(monday(now), -(weeks - 1))
  const rows: FlowWeek[] = Array.from({ length: weeks }, (_, i) => {
    const d = addWeeks(first, i)
    return { week: format(d, 'yyyy-MM-dd'), label: format(d, 'MMM d'), opened: 0, completed: 0 }
  })
  const index = new Map(rows.map((r, i) => [r.week, i]))
  const bucket = (iso: string | null) => {
    if (!iso) return undefined
    const d = parseISO(iso)
    if (!isValid(d)) return undefined
    return index.get(format(monday(d), 'yyyy-MM-dd'))
  }
  for (const t of tasks) {
    const o = bucket(t.created_at)
    if (o !== undefined) rows[o]!.opened += 1
    if (t.status === 'done') {
      const c = bucket(t.completed_at)
      if (c !== undefined) rows[c]!.completed += 1
    }
  }
  return rows
}

export function openTaskCount(tasks: Pick<Task, 'status'>[]): number {
  return tasks.filter((t) => t.status !== 'done').length
}
