import { TASK_STATUSES, byBoardOrder, statusDot } from '@/features/tasks/logic'
import type { Task, TaskStatus } from '@/features/tasks/types'
import type { Project } from '@/features/projects/types'
import type { BoardColumn } from './KanbanBoard'

export function statusColumns(tasks: Task[]): BoardColumn[] {
  return TASK_STATUSES.map((s) => ({
    key: s.value,
    label: s.label,
    dot: statusDot[s.value],
    tasks: tasks.filter((t) => t.status === s.value).sort(byBoardOrder),
  }))
}

/** Columns by the phase of each task's project (read-only grouping). */
export function phaseColumns(tasks: Task[], projects: Project[], phases: string[]): BoardColumn[] {
  const phaseOf = new Map(projects.map((p) => [p.id, p.phase]))
  return phases.map((ph) => ({
    key: `phase:${ph}`,
    label: ph,
    tasks: tasks.filter((t) => phaseOf.get(t.project_id) === ph).sort((a, b) => a.status.localeCompare(b.status) || byBoardOrder(a, b)),
  }))
}

export const isStatus = (key: string): key is TaskStatus => TASK_STATUSES.some((s) => s.value === key)
