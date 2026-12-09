import { describe, expect, it } from 'vitest'
import { buildReport, defaultRange, globalOpenRisks, isValidRange, reportTotals } from '@/features/reports/logic'
import type { Milestone, Project, StatusUpdate } from '@/features/projects/types'
import type { Task } from '@/features/tasks/types'
import type { Risk } from '@/features/tools/types'

const P = (o: Partial<Project>): Project =>
  ({ id: 'p1', name: 'Portal', description: '', client: '', sector: '', lead: null, phase: 'Design', health: 'on_track', start_date: null, target_date: null, tags: [], archived: false, enabled_tools: [], created_at: '2026-10-01T00:00:00Z', updated_at: '', created_by: null, ...o }) as Project
const M = (o: Partial<Milestone>): Milestone => ({ id: 'm', project_id: 'p1', name: 'M', original_date: '2026-12-20', date: '2026-12-20', done: false, done_at: null, created_at: '', ...o })
const now = new Date(2026, 11, 9, 12)
const range = { from: '2026-12-03', to: '2026-12-09' }

describe('report range', () => {
  it('defaults to the last 7 days and validates order', () => {
    expect(defaultRange(now)).toEqual(range)
    expect(isValidRange(range)).toBe(true)
    expect(isValidRange({ from: '2026-12-10', to: '2026-12-09' })).toBe(false)
    expect(isValidRange({ from: '', to: '2026-12-09' })).toBe(false)
  })
})

describe('buildReport', () => {
  const projects = [
    P({ id: 'p1', name: 'Portal', enabled_tools: ['risks'], health: 'at_risk' }),
    P({ id: 'p2', name: 'Archive me', archived: true }),
    P({ id: 'p3', name: 'Finished', phase: 'Complete' }),
    P({ id: 'p4', name: 'Audit' }),
  ]
  const updates = [
    { id: 'u1', project_id: 'p1', body: 'old', health_at_time: 'on_track', author: null, created_at: '2026-11-20T10:00:00Z', updated_at: '' },
    { id: 'u2', project_id: 'p1', body: 'this week', health_at_time: 'at_risk', author: null, created_at: '2026-12-05T10:00:00Z', updated_at: '' },
    { id: 'u3', project_id: 'p1', body: 'after the range', health_at_time: 'off_track', author: null, created_at: '2026-12-12T10:00:00Z', updated_at: '' },
    { id: 'u4', project_id: 'p4', body: 'audit', health_at_time: 'on_track', author: null, created_at: '2026-11-01T10:00:00Z', updated_at: '' },
  ] as StatusUpdate[]
  const milestones = [
    M({ id: 'done-in', done: true, done_at: '2026-12-04T15:00:00Z', date: '2026-12-04', original_date: '2026-12-04' }),
    M({ id: 'done-before', done: true, done_at: '2026-11-04T15:00:00Z' }),
    M({ id: 'soon', date: '2026-12-20', original_date: '2026-12-20' }),
    M({ id: 'far', date: '2027-02-20', original_date: '2027-02-20' }),
    M({ id: 'slipped', date: '2026-12-18', original_date: '2026-12-01' }),
  ]
  const tasks = [
    { id: 't1', project_id: 'p1', status: 'todo', due_date: '2026-12-01' },
    { id: 't2', project_id: 'p1', status: 'done', due_date: '2026-12-01' },
    { id: 't3', project_id: 'p4', status: 'doing', due_date: '2026-12-30' },
  ] as Task[]
  const risks = [
    { id: 'r1', project_id: 'p1', status: 'open', score: 16, created_at: '1' },
    { id: 'r2', project_id: 'p1', status: 'closed', score: 20, created_at: '2' },
    { id: 'r3', project_id: 'p4', status: 'open', score: 9, created_at: '3' },
  ] as Risk[]

  const rows = buildReport({ projects, updates, milestones, tasks, risks }, range, 'Complete', now)

  it('includes only active projects, sorted by name', () => {
    expect(rows.map((r) => r.project.name)).toEqual(['Audit', 'Portal'])
  })

  it('uses the latest update up to the end of the range', () => {
    const portal = rows[1]!
    expect(portal.latest?.body).toBe('this week')
    expect(portal.latestInRange).toBe(true)
    expect(rows[0]!.latestInRange).toBe(false)
  })

  it('splits milestones into completed, upcoming and slipped', () => {
    const portal = rows[1]!
    expect(portal.completed.map((m) => m.id)).toEqual(['done-in'])
    expect(portal.upcoming.map((m) => m.id)).toEqual(['slipped', 'soon'])
    expect(portal.slipped.map((m) => m.id)).toEqual(['slipped'])
  })

  it('lists open risks only where the Risks tool is on, and overdue tasks', () => {
    expect(rows[1]!.openRisks?.map((r) => r.id)).toEqual(['r1'])
    expect(rows[0]!.openRisks).toBeNull()
    expect(rows[1]!.overdueTasks.map((t) => t.id)).toEqual(['t1'])
    expect(globalOpenRisks(projects, risks, 'Complete').map((r) => r.id)).toEqual(['r1'])
  })

  it('totals the report', () => {
    expect(reportTotals(rows)).toEqual({ projects: 2, onTrack: 1, atRisk: 1, offTrack: 0, completedMilestones: 1, slippedMilestones: 1, highRisks: 1, overdueTasks: 1 })
  })
})
