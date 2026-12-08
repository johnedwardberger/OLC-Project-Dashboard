import { format, isValid, parseISO } from 'date-fns'

type DateInput = string | Date | null | undefined

function toDate(value: DateInput): Date | null {
  if (!value) return null
  const d = typeof value === 'string' ? parseISO(value) : value
  return isValid(d) ? d : null
}

/** "Dec 8, 2026", used in text. */
export function formatDate(value: DateInput): string {
  const d = toDate(value)
  return d ? format(d, 'MMM d, yyyy') : ''
}

/** "12/08/26", used in tables. */
export function formatShortDate(value: DateInput): string {
  const d = toDate(value)
  return d ? format(d, 'MM/dd/yy') : ''
}

/** "Tuesday, December 8" */
export function formatLongDay(value: DateInput): string {
  const d = toDate(value)
  return d ? format(d, 'EEEE, MMMM d') : ''
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

/** "John Berger" -> "JB"; falls back to the email's first letters. */
export function initialsFor(name: string | null | undefined, email?: string | null): string {
  const source = (name ?? '').trim()
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean)
    const first = parts[0]?.[0] ?? ''
    const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
    return (first + last).toUpperCase()
  }
  return (email ?? '?').slice(0, 2).toUpperCase()
}
