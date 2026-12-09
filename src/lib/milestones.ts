import { differenceInCalendarDays, isValid, parseISO, startOfDay } from 'date-fns'

function day(value: string | Date): Date | null {
  const d = typeof value === 'string' ? parseISO(value) : value
  return isValid(d) ? startOfDay(d) : null
}

/** Days a milestone has moved from its original date. Positive = later, negative = earlier. */
export function daysSlipped(originalDate: string, currentDate: string): number {
  const a = day(originalDate)
  const b = day(currentDate)
  if (!a || !b) return 0
  return differenceInCalendarDays(b, a)
}

/** A milestone has slipped when it is now later than first planned. */
export function hasSlipped(m: { original_date: string; date: string }): boolean {
  return daysSlipped(m.original_date, m.date) > 0
}

/** Not done, and its date is before today. */
export function isOverdue(m: { date: string; done: boolean }, today: Date = new Date()): boolean {
  if (m.done) return false
  const d = day(m.date)
  return d ? d < startOfDay(today) : false
}

/** "+14 days", "−3 days", "On time" */
export function slipLabel(days: number): string {
  if (days === 0) return 'On time'
  const n = Math.abs(days)
  const unit = n === 1 ? 'day' : 'days'
  return days > 0 ? `+${n} ${unit}` : `−${n} ${unit}`
}
