import { format } from 'date-fns'
import { toCsv, type CsvValue } from '@/lib/csv'
import { healthLabel } from '@/lib/health'
import { personName, type Person } from '@/features/people/usePeople'
import { priorityLabel, statusLabel } from '@/features/tasks/logic'
import type { Project } from '@/features/projects/types'
import type { Task } from '@/features/tasks/types'

/** Column names match the import wizard, so an export can be edited and imported again. */
export function projectsCsv(projects: Project[], people: Person[] | undefined): string {
  return toCsv(
    ['Name', 'Sector', 'Client', 'Phase', 'Health', 'Lead', 'Start date', 'Target date', 'Tags', 'Archived', 'Description'],
    projects.map((p): CsvValue[] => [
      p.name,
      p.sector,
      p.client,
      p.phase,
      healthLabel(p.health),
      p.lead ? personName(people, p.lead) : '',
      p.start_date,
      p.target_date,
      p.tags.join(', '),
      p.archived ? 'Yes' : 'No',
      p.description,
    ]),
  )
}

export function tasksCsv(tasks: Task[], projects: Pick<Project, 'id' | 'name'>[] | undefined, people: Person[] | undefined): string {
  const projectName = (id: string) => projects?.find((p) => p.id === id)?.name ?? ''
  return toCsv(
    ['Project', 'Title', 'Status', 'Priority', 'Assignee', 'Start date', 'Due date', 'Completed', 'Description'],
    tasks.map((t): CsvValue[] => [
      projectName(t.project_id),
      t.title,
      statusLabel(t.status),
      priorityLabel(t.priority),
      t.assignee ? personName(people, t.assignee) : '',
      t.start_date,
      t.due_date,
      t.completed_at ? format(new Date(t.completed_at), 'yyyy-MM-dd') : '',
      t.description,
    ]),
  )
}

/** "website-redesign-tasks-2026-12-09.csv" */
export function exportFileName(base: string, now: Date = new Date()): string {
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug || 'export'}-${format(now, 'yyyy-MM-dd')}.csv`
}
