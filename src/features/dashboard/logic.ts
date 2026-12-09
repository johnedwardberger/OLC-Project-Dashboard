import { addDays, differenceInCalendarDays, isValid, parseISO, startOfDay, startOfWeek, subWeeks } from 'date-fns'
import type { Health } from '@/lib/health'
import { hasSlipped } from '@/lib/milestones'
import type { Milestone, Project, StatusUpdate } from '@/features/projects/types'
import { isTaskOverdue } from '@/features/tasks/logic'
import type { Task } from '@/features/tasks/types'

type Update = Pick<StatusUpdate, 'project_id' | 'health_at_time' | 'created_at' | 'body'>

const toDate = (v: string) => {
  const d = parseISO(v)
  return isValid(d) ? d : null
}

export interface StripCell {
  weekStart: Date
  /** The last update posted that week, if any. */
  update: Update | null
  health: Health | null
}

/** One cell per week (Monday start), oldest first, ending with the current week. */
export function healthStrip(updates: Update[], now: Date = new Date(), weeks = 12): StripCell[] {
  const thisWeek = startOfWeek(now, { weekStartsOn: 1 })
  const cells: StripCell[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const weekStart = subWeeks(thisWeek, i)
    const weekEnd = addDays(weekStart, 7)
    let latest: Update | null = null
    for (const u of updates) {
      const d = toDate(u.created_at)
      if (!d || d < weekStart || d >= weekEnd) continue
      if (!latest || u.created_at > latest.created_at) latest = u
    }
    cells.push({ weekStart, update: latest, health: latest?.health_at_time ?? null })
  }
  return cells
}

/** The newest update per project. */
export function latestUpdates<T extends Update>(updates: T[]): Map<string, T> {
  const map = new Map<string, T>()
  for (const u of updates) {
    const cur = map.get(u.project_id)
    if (!cur || u.created_at > cur.created_at) map.set(u.project_id, u)
  }
  return map
}

/**
 * Stale: no status update for `staleDays` or more. A project that never had one counts from
 * the day it was created, so a brand-new project isn't flagged at once.
 */
export function isStale(
  project: Pick<Project, 'created_at' | 'archived' | 'phase'>,
  lastUpdateAt: string | null | undefined,
  staleDays: number,
  now: Date = new Date(),
  completePhase?: string,
): boolean {
  if (project.archived) return false
  if (completePhase && project.phase === completePhase) return false
  const since = toDate(lastUpdateAt ?? project.created_at)
  if (!since) return false
  return differenceInCalendarDays(now, since) >= staleDays
}

/** Days a blocked task has been blocked, or null when it isn't blocked. */
export function blockedDays(task: Pick<Task, 'status' | 'status_changed_at'>, now: Date = new Date()): number | null {
  if (task.status !== 'blocked') return null
  const since = toDate(task.status_changed_at)
  return since ? differenceInCalendarDays(now, since) : null
}

export function isBlockedTooLong(task: Pick<Task, 'status' | 'status_changed_at'>, limitDays: number, now: Date = new Date()): boolean {
  const d = blockedDays(task, now)
  return d !== null && d >= limitDays
}

/** Open milestones that are later than first planned. */
export function slippedMilestones<M extends Pick<Milestone, 'done' | 'date' | 'original_date'>>(milestones: M[]): M[] {
  return milestones.filter((m) => !m.done && hasSlipped(m))
}

export function nextMilestone<M extends Pick<Milestone, 'done' | 'date'>>(milestones: M[]): M | undefined {
  return milestones.filter((m) => !m.done).sort((a, b) => a.date.localeCompare(b.date))[0]
}

/** Due between today and `days` from now (inclusive), as yyyy-MM-dd comparisons in local time. */
export function dueWithin(date: string | null, days: number, now: Date = new Date()): boolean {
  if (!date) return false
  const d = toDate(date)
  if (!d) return false
  const diff = differenceInCalendarDays(startOfDay(d), startOfDay(now))
  return diff >= 0 && diff <= days
}

export interface Summary {
  active: number
  onTrack: number
  atRisk: number
  offTrack: number
  overdueTasks: number
  milestonesNext14: number
}

export function summarize(projects: Project[], tasks: Task[], milestones: Milestone[], now: Date = new Date()): Summary {
  const live = projects.filter((p) => !p.archived)
  const liveIds = new Set(live.map((p) => p.id))
  return {
    active: live.length,
    onTrack: live.filter((p) => p.health === 'on_track').length,
    atRisk: live.filter((p) => p.health === 'at_risk').length,
    offTrack: live.filter((p) => p.health === 'off_track').length,
    overdueTasks: tasks.filter((t) => liveIds.has(t.project_id) && isTaskOverdue(t, now)).length,
    milestonesNext14: milestones.filter((m) => liveIds.has(m.project_id) && !m.done && dueWithin(m.date, 14, now)).length,
  }
}

export interface AttentionItems {
  stale: { project: Project; lastUpdateAt: string | null }[]
  blocked: { task: Task; days: number }[]
  slipped: Milestone[]
}

export function needsAttention(
  projects: Project[],
  tasks: Task[],
  milestones: Milestone[],
  updates: Update[],
  settings: { stale_update_days: number; blocked_alert_days: number; phase_names?: string[] },
  now: Date = new Date(),
): AttentionItems {
  const live = projects.filter((p) => !p.archived)
  const liveIds = new Set(live.map((p) => p.id))
  const last = latestUpdates(updates)
  const completePhase = settings.phase_names?.[settings.phase_names.length - 1]
  return {
    stale: live
      .filter((p) => isStale(p, last.get(p.id)?.created_at, settings.stale_update_days, now, completePhase))
      .map((p) => ({ project: p, lastUpdateAt: last.get(p.id)?.created_at ?? null })),
    blocked: tasks
      .filter((t) => liveIds.has(t.project_id) && isBlockedTooLong(t, settings.blocked_alert_days, now))
      .map((t) => ({ task: t, days: blockedDays(t, now) ?? 0 }))
      .sort((a, b) => b.days - a.days),
    slipped: slippedMilestones(milestones.filter((m) => liveIds.has(m.project_id))),
  }
}

export const attentionCount = (a: AttentionItems) => a.stale.length + a.blocked.length + a.slipped.length
