import { describe, expect, it } from 'vitest'
import { applyDrag, dayOffset, shiftISODate, ticks, timelineRange } from '@/features/timeline/scale'

describe('timeline scale', () => {
  const today = new Date(2026, 11, 9)

  it('shifts ISO dates across months and years', () => {
    expect(shiftISODate('2027-01-30', 3)).toBe('2027-02-02')
    expect(shiftISODate('2027-01-02', -3)).toBe('2026-12-30')
    expect(shiftISODate('2027-03-13', 1)).toBe('2027-03-14')
  })

  it('moves both dates, or resizes one without crossing the other', () => {
    expect(applyDrag('move', '2027-01-01', '2027-01-10', 5)).toEqual({ start: '2027-01-06', end: '2027-01-15' })
    expect(applyDrag('start', '2027-01-01', '2027-01-10', 3)).toEqual({ start: '2027-01-04', end: '2027-01-10' })
    expect(applyDrag('start', '2027-01-01', '2027-01-10', 30)).toEqual({ start: '2027-01-10', end: '2027-01-10' })
    expect(applyDrag('end', '2027-01-01', '2027-01-10', -30)).toEqual({ start: '2027-01-01', end: '2027-01-01' })
  })

  it('covers every date plus today, aligned to the zoom', () => {
    const r = timelineRange(['2027-03-31', '2026-11-02', null], today, 'month')
    expect(r.start.getDate()).toBe(1)
    expect(r.start <= new Date(2026, 10, 2)).toBe(true)
    expect(r.end > new Date(2027, 2, 31)).toBe(true)
    const w = timelineRange([], today, 'week')
    expect(w.start.getDay()).toBe(1)
    expect(dayOffset(today, w.start)).toBeGreaterThan(0)
  })

  it('labels month and week ticks that tile the range', () => {
    const r = timelineRange(['2027-02-15'], today, 'week')
    const t = ticks(r, 'week')
    const total = t.bottom.reduce((n, x) => n + x.days, 0)
    expect(total).toBe(dayOffset(r.end, r.start))
    expect(t.top.reduce((n, x) => n + x.days, 0)).toBe(total)
    expect(t.bottom[0]?.offset).toBe(0)
  })
})
