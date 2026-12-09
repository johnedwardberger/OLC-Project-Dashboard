import { addDays, format, isValid, parseISO, subDays } from 'date-fns'
import { healthStrip, latestUpdates, slippedMilestones, type StripCell } from '@/features/dashboard/logic'
import { isTaskOverdue } from '@/features/tasks/logic'
import { isHighOpenRisk, sortRisks } from '@/features/tools/risks/logic'
import type { Milestone, Project, StatusUpdate } from '@/features/projects/types'
import type { Task } from '@/features/tasks/types'
import type { Risk } from '@/features/tools/types'

/** Inclusive date range, yyyy-MM-dd. */
export interface ReportRange {
  from: string
  to: string
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

/** The last 7 days, ending today. */
export function defaultRange(now: Date = new Date()): ReportRange {
  return { from: ymd(subDays(now, 6)), to: ymd(now) }
}

export function isValidRange(r: ReportRange): boolean {
  const a = parseISO(r.from)
  const b = parseISO(r.to)
  return isValid(a) && isValid(b) && r.from <= r.to
}

/** Local calendar day of a timestamp or date string. */
const dayOf = (iso: string | null): string | null => {
  if (!iso) return null
  const d = parseISO(iso)
  return isValid(d) ? ymd(d) : null
}

export const UPCOMING_DAYS = 14

export interface ProjectReport {
  project: Project
  strip: StripCell[]
  latest: StatusUpdate | undefined
  /** The latest update was posted inside the range. */
  latestInRange: boolean
  completed: Milestone[]
  upcoming: Milestone[]
  slipped: Milestone[]
  /** Open risks, highest score first. Null when the project doesn't use the Risks tool. */
  openRisks: Risk[] | null
  overdueTasks: Task[]
}

export interface ReportInput {
  projects: Project[]
  updates: StatusUpdate[]
  milestones: Milestone[]
  tasks: Task[]
  risks: Risk[]
}

/** Projects that are neither archived nor in the final phase. */
export function activeProjects(projects: Project[], completePhase?: string): Project[] {
  return projects.filter((p) => !p.archived && p.phase !== completePhase)
}

export function buildReport(input: ReportInput, range: ReportRange, completePhase?: string, now: Date = new Date()): ProjectReport[] {
  const end = parseISO(range.to)
  const upcomingLimit = ymd(addDays(end, UPCOMING_DAYS))
  const latest = latestUpdates(input.updates.filter((u) => (dayOf(u.created_at) ?? '') <= range.to))
  const byProject = <T extends { project_id: string }>(rows: T[], id: string) => rows.filter((r) => r.project_id === id)

  return activeProjects(input.projects, completePhase)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((project) => {
      const ms = byProject(input.milestones, project.id)
      const last = latest.get(project.id)
      const lastDay = dayOf(last?.created_at ?? null)
      return {
        project,
        strip: healthStrip(byProject(input.updates, project.id), end),
        latest: last,
        latestInRange: Boolean(lastDay && lastDay >= range.from && lastDay <= range.to),
        completed: ms
          .filter((m) => {
            const d = dayOf(m.done_at)
            return m.done && d !== null && d >= range.from && d <= range.to
          })
          .sort((a, b) => (a.done_at ?? '').localeCompare(b.done_at ?? '')),
        upcoming: ms.filter((m) => !m.done && m.date <= upcomingLimit).sort((a, b) => a.date.localeCompare(b.date)),
        slipped: slippedMilestones(ms).sort((a, b) => a.date.localeCompare(b.date)),
        openRisks: project.enabled_tools.includes('risks')
          ? sortRisks(byProject(input.risks, project.id).filter((r) => r.status === 'open'))
          : null,
        overdueTasks: byProject(input.tasks, project.id)
          .filter((t) => isTaskOverdue(t, now))
          .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '')),
      }
    })
}

/** Open risks on active projects that use the Risks tool, for the global heat map. */
export function globalOpenRisks(projects: Project[], risks: Risk[], completePhase?: string): Risk[] {
  const ids = new Set(activeProjects(projects, completePhase).filter((p) => p.enabled_tools.includes('risks')).map((p) => p.id))
  return risks.filter((r) => r.status === 'open' && ids.has(r.project_id))
}

export interface ReportTotals {
  projects: number
  onTrack: number
  atRisk: number
  offTrack: number
  completedMilestones: number
  slippedMilestones: number
  highRisks: number
  overdueTasks: number
}

export function reportTotals(rows: ProjectReport[]): ReportTotals {
  const count = (h: string) => rows.filter((r) => r.project.health === h).length
  return {
    projects: rows.length,
    onTrack: count('on_track'),
    atRisk: count('at_risk'),
    offTrack: count('off_track'),
    completedMilestones: rows.reduce((s, r) => s + r.completed.length, 0),
    slippedMilestones: rows.reduce((s, r) => s + r.slipped.length, 0),
    highRisks: rows.reduce((s, r) => s + (r.openRisks?.filter(isHighOpenRisk).length ?? 0), 0),
    overdueTasks: rows.reduce((s, r) => s + r.overdueTasks.length, 0),
  }
}
