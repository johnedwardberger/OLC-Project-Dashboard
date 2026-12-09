import { describe, expect, it } from 'vitest'
import {
  attentionCount,
  blockedDays,
  dueWithin,
  healthStrip,
  isStale,
  latestUpdates,
  needsAttention,
  nextMilestone,
  summarize,
} from '@/features/dashboard/logic'
import type { Milestone, Project } from '@/features/projects/types'
import type { Task } from '@/features/tasks/types'

const now = new Date(2026, 11, 9, 10) // Wed Dec 9, 2026
const iso = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).toISOString()

const project = (p: Partial<Project> & { id: string }): Project => ({
  name: p.id, description: '', client: '', sector: '', lead: null, phase: 'Design', health: 'on_track', start_date: null, target_date: null,
  tags: [], archived: false, enabled_tools: [], created_at: iso(2026, 9, 1), updated_at: '', created_by: null, ...p,
})
const task = (t: Partial<Task> & { id: string }): Task => ({
  project_id: 'p1', title: t.id, description: '', assignee: null, start_date: null, due_date: null, status: 'todo',
  status_changed_at: iso(2026, 12, 1), priority: 'med', sort_order: 0, milestone_id: null, completed_at: null,
  created_at: '', updated_at: '', created_by: null, ...t,
})
const ms = (m: Partial<Milestone> & { id: string; date: string }): Milestone => ({
  project_id: 'p1', name: m.id, original_date: m.date, done: false, done_at: null, created_at: '', ...m,
})

describe('health strip', () => {
  it('has 12 weekly cells ending this week, using each week\'s last update', () => {
    const strip = healthStrip(
      [
        { project_id: 'p1', health_at_time: 'on_track', created_at: iso(2026, 12, 7), body: 'Mon' },
        { project_id: 'p1', health_at_time: 'at_risk', created_at: iso(2026, 12, 9), body: 'Wed' },
        { project_id: 'p1', health_at_time: 'off_track', created_at: iso(2026, 11, 30), body: 'last week' },
        { project_id: 'p1', health_at_time: 'off_track', created_at: iso(2026, 8, 1), body: 'too old' },
      ],
      now,
    )
    expect(strip).toHaveLength(12)
    expect(strip[11]?.health).toBe('at_risk')
    expect(strip[11]?.update?.body).toBe('Wed')
    expect(strip[10]?.health).toBe('off_track')
    expect(strip.filter((c) => c.health).length).toBe(2)
    expect(strip[0]?.weekStart.getDay()).toBe(1)
  })
})

describe('stale detection', () => {
  it('flags projects with no update for the threshold', () => {
    expect(isStale(project({ id: 'a' }), iso(2026, 11, 25), 14, now)).toBe(true)
    expect(isStale(project({ id: 'a' }), iso(2026, 11, 26), 14, now)).toBe(false)
  })

  it('counts from creation when a project never had an update', () => {
    expect(isStale(project({ id: 'a', created_at: iso(2026, 12, 1) }), null, 14, now)).toBe(false)
    expect(isStale(project({ id: 'a', created_at: iso(2026, 11, 1) }), null, 14, now)).toBe(true)
  })

  it('ignores archived and completed projects', () => {
    expect(isStale(project({ id: 'a', archived: true }), null, 14, now)).toBe(false)
    expect(isStale(project({ id: 'a', phase: 'Complete' }), null, 14, now, 'Complete')).toBe(false)
  })
})

describe('blocked, slipped and due dates', () => {
  it('measures how long a task has been blocked', () => {
    expect(blockedDays(task({ id: 'a', status: 'blocked', status_changed_at: iso(2026, 12, 1) }), now)).toBe(8)
    expect(blockedDays(task({ id: 'a', status: 'doing' }), now)).toBeNull()
  })

  it('finds the next open milestone', () => {
    expect(nextMilestone([ms({ id: 'a', date: '2026-12-01', done: true }), ms({ id: 'b', date: '2027-01-05' }), ms({ id: 'c', date: '2026-12-20' })])?.id).toBe('c')
  })

  it('checks due windows by calendar day', () => {
    expect(dueWithin('2026-12-09', 7, now)).toBe(true)
    expect(dueWithin('2026-12-16', 7, now)).toBe(true)
    expect(dueWithin('2026-12-17', 7, now)).toBe(false)
    expect(dueWithin('2026-12-08', 7, now)).toBe(false)
  })
})

describe('summary and needs attention', () => {
  const projects = [
    project({ id: 'p1', health: 'at_risk' }),
    project({ id: 'p2', health: 'off_track' }),
    project({ id: 'p3', archived: true, health: 'off_track' }),
  ]
  const tasks = [
    task({ id: 'late', due_date: '2026-12-01' }),
    task({ id: 'archived-late', project_id: 'p3', due_date: '2026-12-01' }),
    task({ id: 'blocked', status: 'blocked', status_changed_at: iso(2026, 11, 20) }),
    task({ id: 'just-blocked', status: 'blocked', status_changed_at: iso(2026, 12, 8) }),
  ]
  const milestones = [
    ms({ id: 'soon', date: '2026-12-20' }),
    ms({ id: 'slipped', date: '2027-01-10', original_date: '2026-12-15' }),
    ms({ id: 'done-slipped', date: '2027-01-10', original_date: '2026-12-15', done: true }),
  ]

  it('counts the summary row for active projects only', () => {
    expect(summarize(projects, tasks, milestones, now)).toEqual({
      active: 2, onTrack: 0, atRisk: 1, offTrack: 1, overdueTasks: 1, milestonesNext14: 1,
    })
  })

  it('lists stale projects, long-blocked tasks and slipped milestones', () => {
    const updates = [{ project_id: 'p1', health_at_time: 'at_risk' as const, created_at: iso(2026, 12, 7), body: '' }]
    const a = needsAttention(projects, tasks, milestones, updates, { stale_update_days: 14, blocked_alert_days: 7 }, now)
    expect(a.stale.map((s) => s.project.id)).toEqual(['p2'])
    expect(a.blocked.map((b) => b.task.id)).toEqual(['blocked'])
    expect(a.slipped.map((m) => m.id)).toEqual(['slipped'])
    expect(attentionCount(a)).toBe(3)
  })

  it('keeps the newest update per project', () => {
    const m = latestUpdates([
      { project_id: 'p1', health_at_time: 'on_track', created_at: '2026-12-01T00:00:00Z', body: 'old' },
      { project_id: 'p1', health_at_time: 'at_risk', created_at: '2026-12-08T00:00:00Z', body: 'new' },
    ])
    expect(m.get('p1')?.body).toBe('new')
  })
})
