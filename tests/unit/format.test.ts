import { describe, expect, it } from 'vitest'
import { formatDate, formatShortDate, greeting, initialsFor } from '@/lib/format'

describe('date formatting', () => {
  it('formats text and table dates as the spec shows', () => {
    expect(formatDate('2026-12-08')).toBe('Dec 8, 2026')
    expect(formatShortDate('2026-12-08')).toBe('12/08/26')
  })

  it('returns an empty string for missing or bad dates', () => {
    expect(formatDate(null)).toBe('')
    expect(formatShortDate('not a date')).toBe('')
  })

  it('greets by time of day', () => {
    expect(greeting(new Date(2026, 11, 8, 9))).toBe('Good morning')
    expect(greeting(new Date(2026, 11, 8, 14))).toBe('Good afternoon')
    expect(greeting(new Date(2026, 11, 8, 20))).toBe('Good evening')
  })
})

describe('initials', () => {
  it('uses first and last name', () => {
    expect(initialsFor('John Edward Berger')).toBe('JB')
    expect(initialsFor('Alex')).toBe('A')
  })
  it('falls back to the email', () => {
    expect(initialsFor('', 'boss@example.com')).toBe('BO')
  })
})
