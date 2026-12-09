import { describe, expect, it } from 'vitest'
import { openTaskCount, taskFlow } from '@/features/tracking/taskFlow'
import { formatMetric, lastChange, parseMetricValue, seriesFor, targetStatus } from '@/features/metrics/logic'
import type { MetricValue } from '@/features/metrics/types'

describe('taskFlow', () => {
  // Wednesday 9 Dec 2026; its week starts Monday 7 Dec.
  const now = new Date(2026, 11, 9, 12)

  it('builds Monday-start weeks, oldest first', () => {
    const rows = taskFlow([], now, 3)
    expect(rows.map((r) => r.week)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07'])
    expect(rows[2]!.label).toBe('Dec 7')
  })

  it('counts opened and completed tasks in their weeks and ignores older ones', () => {
    const rows = taskFlow(
      [
        { created_at: '2026-12-07T10:00:00', completed_at: '2026-12-08T10:00:00', status: 'done' },
        { created_at: '2026-12-01T10:00:00', completed_at: null, status: 'doing' },
        { created_at: '2026-10-01T10:00:00', completed_at: '2026-12-02T10:00:00', status: 'done' },
        // Reopened: completed_at may linger but it isn't done any more.
        { created_at: '2026-12-06T10:00:00', completed_at: '2026-12-08T10:00:00', status: 'todo' },
      ],
      now,
      3,
    )
    expect(rows.map((r) => [r.opened, r.completed])).toEqual([
      [0, 0],
      [2, 1],
      [1, 1],
    ])
  })

  it('counts open tasks', () => {
    expect(openTaskCount([{ status: 'todo' }, { status: 'done' }, { status: 'blocked' }])).toBe(2)
  })
})

describe('metrics logic', () => {
  const v = (date: string, value: string | number, created = '2026-01-01T00:00:00Z'): MetricValue => ({
    id: date + created,
    metric_id: 'm1',
    date,
    value,
    note: '',
    logged_by: null,
    created_at: created,
  }) as MetricValue

  it('orders a series by date, then by when it was logged', () => {
    const pts = seriesFor('m1', [v('2026-02-01', '5'), v('2026-01-01', 3, '2026-01-02T00:00:00Z'), v('2026-01-01', 2)])
    expect(pts.map((p) => p.value)).toEqual([2, 3, 5])
  })

  it('checks the target in the right direction', () => {
    expect(targetStatus({ target_value: 10, direction: 'up' }, 12)).toBe('met')
    expect(targetStatus({ target_value: '10', direction: 'down' }, 12)).toBe('not_met')
    expect(targetStatus({ target_value: null, direction: 'up' }, 12)).toBe('no_target')
    expect(targetStatus({ target_value: 10, direction: 'up' }, null)).toBe('no_data')
  })

  it('judges the last change by direction', () => {
    const pts = [
      { date: 'a', value: 10, note: '' },
      { date: 'b', value: 8, note: '' },
    ]
    expect(lastChange(pts, 'down')).toEqual({ delta: -2, good: true })
    expect(lastChange(pts, 'up')).toEqual({ delta: -2, good: false })
    expect(lastChange(pts.slice(0, 1), 'up')).toBeNull()
  })

  it('formats and parses values', () => {
    expect(formatMetric(1200.5, 'donors')).toBe('1,200.5 donors')
    expect(formatMetric(45, '%')).toBe('45%')
    expect(formatMetric(9.999, '$')).toBe('$10')
    expect(formatMetric(null)).toBe('—')
    expect(parseMetricValue('1,200.5')).toBe(1200.5)
    expect(parseMetricValue('-3')).toBe(-3)
    expect(parseMetricValue('$40')).toBe(40)
    expect(parseMetricValue('abc')).toBeNull()
    expect(parseMetricValue('')).toBeNull()
  })
})
