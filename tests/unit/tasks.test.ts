import { describe, expect, it } from 'vitest'
import { emptyTaskFilters, filterTasks, groupBy, isTaskOverdue, orderAt, positionBetween, taskFilterCount } from '@/features/tasks/logic'
import { phaseColumns, statusColumns } from '@/features/kanban/board-helpers'
import type { Task } from '@/features/tasks/types'
import type { Project } from '@/features/projects/types'

function task(t: Partial<Task> & { id: string }): Task {
  return {
    project_id: 'p1',
    title: t.id,
    description: '',
    assignee: null,
    start_date: null,
    due_date: null,
    status: 'todo',
    status_changed_at: '',
    priority: 'med',
    sort_order: 0,
    milestone_id: null,
    completed_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '',
    created_by: null,
    ...t,
  }
}

describe('board ordering', () => {
  it('places items between neighbours', () => {
    expect(positionBetween(undefined, undefined)).toBe(1000)
    expect(positionBetween(1000, undefined)).toBe(2000)
    expect(positionBetween(undefined, 1000)).toBe(0)
    expect(positionBetween(1000, 2000)).toBe(1500)
  })

  it('computes the order for a drop position', () => {
    const col = [{ sort_order: 10 }, { sort_order: 20 }, { sort_order: 30 }]
    expect(orderAt(col, 0)).toBeLessThan(10)
    expect(orderAt(col, 1)).toBe(15)
    expect(orderAt(col, 3)).toBeGreaterThan(30)
    expect(orderAt(col, 99)).toBeGreaterThan(30)
    expect(orderAt([], 0)).toBe(1000)
  })

  it('builds status columns in board order', () => {
    const cols = statusColumns([
      task({ id: 'b', sort_order: 2 }),
      task({ id: 'a', sort_order: 1 }),
      task({ id: 'x', status: 'blocked' }),
    ])
    expect(cols.map((c) => c.key)).toEqual(['todo', 'doing', 'blocked', 'done'])
    expect(cols[0]?.tasks.map((t) => t.id)).toEqual(['a', 'b'])
    expect(cols[2]?.tasks).toHaveLength(1)
  })

  it('groups tasks by their project phase', () => {
    const projects = [{ id: 'p1', phase: 'Design' }, { id: 'p2', phase: 'Review' }] as Project[]
    const cols = phaseColumns([task({ id: 'a' }), task({ id: 'b', project_id: 'p2' })], projects, ['Planning', 'Design', 'Review'])
    expect(cols.map((c) => c.tasks.length)).toEqual([0, 1, 1])
  })
})

describe('task filters and overdue', () => {
  const tasks = [
    task({ id: 'a', assignee: 'u1', priority: 'high', title: 'Call vendor' }),
    task({ id: 'b', project_id: 'p2', status: 'done' }),
    task({ id: 'c', description: 'vendor quote' }),
  ]

  it('filters by project, assignee, priority, status and text', () => {
    expect(filterTasks(tasks, { ...emptyTaskFilters, project: 'p2' }).map((t) => t.id)).toEqual(['b'])
    expect(filterTasks(tasks, { ...emptyTaskFilters, assignee: 'none' }).map((t) => t.id)).toEqual(['b', 'c'])
    expect(filterTasks(tasks, { ...emptyTaskFilters, priority: 'high' }).map((t) => t.id)).toEqual(['a'])
    expect(filterTasks(tasks, { ...emptyTaskFilters, status: 'done' }).map((t) => t.id)).toEqual(['b'])
    expect(filterTasks(tasks, { ...emptyTaskFilters, search: 'VENDOR' }).map((t) => t.id)).toEqual(['a', 'c'])
    expect(taskFilterCount({ ...emptyTaskFilters, project: 'p2', search: ' ' })).toBe(1)
  })

  it('flags open tasks past their due date', () => {
    const today = new Date(2027, 0, 10, 9)
    expect(isTaskOverdue({ due_date: '2027-01-09', status: 'doing' }, today)).toBe(true)
    expect(isTaskOverdue({ due_date: '2027-01-10', status: 'doing' }, today)).toBe(false)
    expect(isTaskOverdue({ due_date: '2027-01-09', status: 'done' }, today)).toBe(false)
    expect(isTaskOverdue({ due_date: null, status: 'todo' }, today)).toBe(false)
  })

  it('groups with empty listed groups kept', () => {
    const g = groupBy(tasks, (t) => t.status, [{ key: 'todo', label: 'To do' }, { key: 'blocked', label: 'Blocked' }], (k) => k)
    expect(g.map((x) => [x.key, x.items.length])).toEqual([['todo', 2], ['blocked', 0], ['done', 1]])
  })
})
