import { describe, expect, it } from 'vitest'
import { calendarItems, itemsByDay, monthGrid, projectColors, weekDays } from '@/features/calendar/logic'
import type { Milestone, Project } from '@/features/projects/types'
import type { Task } from '@/features/tasks/types'

const p = (id: string, extra: Partial<Project> = {}) => ({ id, archived: false, created_at: `2026-0${id.length}-01`, ...extra }) as Project

describe('calendar grid', () => {
  it('covers December 2026 in whole Sunday-first weeks', () => {
    const g = monthGrid(new Date(2026, 11, 9))
    expect(g).toHaveLength(5)
    expect(g[0]?.[0]?.getDay()).toBe(0)
    expect(g[0]?.[0]?.getDate()).toBe(29) // Nov 29
    expect(g[4]?.[6]?.getDate()).toBe(2) // Jan 2
  })

  it('lists the week around a date', () => {
    const w = weekDays(new Date(2026, 11, 9))
    expect(w.map((d) => d.getDate())).toEqual([6, 7, 8, 9, 10, 11, 12])
  })
})

describe('calendar items', () => {
  const tasks = [
    { id: 't1', title: 'B task', project_id: 'a', due_date: '2026-12-10', status: 'todo' },
    { id: 't2', title: 'No date', project_id: 'a', due_date: null, status: 'todo' },
    { id: 't3', title: 'Archived', project_id: 'x', due_date: '2026-12-10', status: 'todo' },
    { id: 't4', title: 'Late', project_id: 'a', due_date: '2026-12-01', status: 'doing' },
  ] as Task[]
  const milestones = [{ id: 'm1', name: 'A milestone', project_id: 'a', date: '2026-12-10', original_date: '2026-12-10', done: false }] as Milestone[]
  const projects = [p('a'), p('x', { archived: true })]

  it('includes dated tasks and milestones of active projects, milestones first', () => {
    const items = calendarItems(tasks, milestones, projects, '', new Date(2026, 11, 9))
    expect(items.map((i) => i.id)).toEqual(['t4', 'm1', 't1'])
    expect(items[0]?.overdue).toBe(true)
    expect(itemsByDay(items).get('2026-12-10')?.length).toBe(2)
  })

  it('filters by project', () => {
    expect(calendarItems(tasks, milestones, projects, 'zzz')).toHaveLength(0)
  })

  it('gives each project a stable color', () => {
    const c = projectColors([p('bb'), p('a')])
    expect(c.get('a')).toBe('#1E2B45')
    expect(c.get('bb')).toBe('#A8874A')
  })
})
