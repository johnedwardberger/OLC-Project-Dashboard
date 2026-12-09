import { describe, expect, it } from 'vitest'
import { daysSlipped, hasSlipped, isOverdue, slipLabel } from '@/lib/milestones'

describe('milestone slip logic', () => {
  it('counts calendar days between the original and current date', () => {
    expect(daysSlipped('2027-02-01', '2027-02-15')).toBe(14)
    expect(daysSlipped('2027-02-15', '2027-02-01')).toBe(-14)
    expect(daysSlipped('2027-02-01', '2027-02-01')).toBe(0)
  })

  it('handles month and daylight-saving boundaries', () => {
    expect(daysSlipped('2027-03-13', '2027-03-15')).toBe(2)
    expect(daysSlipped('2026-12-30', '2027-01-02')).toBe(3)
  })

  it('only counts later dates as slipped', () => {
    expect(hasSlipped({ original_date: '2027-02-01', date: '2027-02-02' })).toBe(true)
    expect(hasSlipped({ original_date: '2027-02-01', date: '2027-01-20' })).toBe(false)
  })

  it('flags open milestones dated before today as overdue', () => {
    const today = new Date(2027, 1, 10, 15)
    expect(isOverdue({ date: '2027-02-09', done: false }, today)).toBe(true)
    expect(isOverdue({ date: '2027-02-10', done: false }, today)).toBe(false)
    expect(isOverdue({ date: '2027-02-09', done: true }, today)).toBe(false)
  })

  it('labels the slip', () => {
    expect(slipLabel(0)).toBe('On time')
    expect(slipLabel(1)).toBe('+1 day')
    expect(slipLabel(14)).toBe('+14 days')
    expect(slipLabel(-3)).toBe('−3 days')
  })
})
