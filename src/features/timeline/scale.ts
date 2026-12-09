import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  addMonths,
  addQuarters,
  addWeeks,
} from 'date-fns'

export type Zoom = 'day' | 'week' | 'month' | 'quarter'

export const ZOOMS: { value: Zoom; label: string; pxPerDay: number }[] = [
  { value: 'day', label: 'Day', pxPerDay: 36 },
  { value: 'week', label: 'Week', pxPerDay: 14 },
  { value: 'month', label: 'Month', pxPerDay: 4.5 },
  { value: 'quarter', label: 'Quarter', pxPerDay: 1.6 },
]

export const pxPerDay = (z: Zoom) => ZOOMS.find((x) => x.value === z)?.pxPerDay ?? 14

export function parseDay(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = parseISO(iso)
  return isValid(d) ? startOfDay(d) : null
}

export const toISODate = (d: Date) => format(d, 'yyyy-MM-dd')

/** "2027-01-30" + 3 -> "2027-02-02" (calendar days, local time). */
export function shiftISODate(iso: string, days: number): string {
  const d = parseDay(iso)
  return d ? toISODate(addDays(d, days)) : iso
}

/** The visible range: every date plus a margin, widened to whole units of the zoom. */
export function timelineRange(dates: (string | null | undefined)[], today: Date, zoom: Zoom): { start: Date; end: Date } {
  const days = dates.map(parseDay).filter((d): d is Date => d !== null)
  const t = startOfDay(today)
  let min = days.reduce((a, b) => (b < a ? b : a), addDays(t, -14))
  let max = days.reduce((a, b) => (b > a ? b : a), addDays(t, 60))
  min = addDays(min, -7)
  max = addDays(max, 14)
  switch (zoom) {
    case 'day':
    case 'week':
      return { start: startOfWeek(min, { weekStartsOn: 1 }), end: addDays(startOfWeek(max, { weekStartsOn: 1 }), 7) }
    case 'month':
      return { start: startOfMonth(min), end: addDays(endOfMonth(max), 1) }
    case 'quarter':
      return { start: startOfQuarter(min), end: addQuarters(startOfQuarter(max), 1) }
  }
}

export const dayOffset = (d: Date, rangeStart: Date) => differenceInCalendarDays(d, rangeStart)

export type DragMode = 'move' | 'start' | 'end'

/** New dates after dragging by `delta` days. Resizing never lets the end pass the start. */
export function applyDrag(mode: DragMode, start: string, end: string, delta: number): { start: string; end: string } {
  if (mode === 'move') return { start: shiftISODate(start, delta), end: shiftISODate(end, delta) }
  if (mode === 'start') {
    const next = shiftISODate(start, delta)
    return { start: next > end ? end : next, end }
  }
  const next = shiftISODate(end, delta)
  return { start, end: next < start ? start : next }
}

export interface Tick {
  key: string
  label: string
  /** Days from the range start. */
  offset: number
  days: number
}

/** Header labels: a coarse top row and a finer bottom row for the zoom. */
export function ticks(range: { start: Date; end: Date }, zoom: Zoom): { top: Tick[]; bottom: Tick[] } {
  const build = (first: Date, next: (d: Date) => Date, label: (d: Date) => string): Tick[] => {
    const out: Tick[] = []
    for (let d = first; d < range.end; d = next(d)) {
      const s = d < range.start ? range.start : d
      const e = next(d) > range.end ? range.end : next(d)
      out.push({ key: toISODate(d), label: label(d), offset: dayOffset(s, range.start), days: differenceInCalendarDays(e, s) })
    }
    return out
  }
  const months = () => build(startOfMonth(range.start), (d) => addMonths(d, 1), (d) => format(d, zoom === 'month' ? 'MMM' : 'MMMM yyyy'))
  const years = () => build(new Date(range.start.getFullYear(), 0, 1), (d) => new Date(d.getFullYear() + 1, 0, 1), (d) => format(d, 'yyyy'))
  switch (zoom) {
    case 'day':
      return { top: months(), bottom: build(range.start, (d) => addDays(d, 1), (d) => format(d, 'd')) }
    case 'week':
      return { top: months(), bottom: build(startOfWeek(range.start, { weekStartsOn: 1 }), (d) => addWeeks(d, 1), (d) => format(d, 'MMM d')) }
    case 'month':
      return { top: years(), bottom: months() }
    case 'quarter':
      return { top: years(), bottom: build(startOfQuarter(range.start), (d) => addQuarters(d, 1), (d) => `Q${Math.floor(d.getMonth() / 3) + 1}`) }
  }
}
