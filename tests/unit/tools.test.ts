import { describe, expect, it } from 'vitest'
import { RECOMMENDED_TOOLS, toggleTool } from '@/features/tools/registry'
import { filterRisks, heatCounts, isHighOpenRisk, riskLevel, sortRisks } from '@/features/tools/risks/logic'
import { budgetTotals, byCategory, cumulativeSpend, parseAmount, undatedSpendCount } from '@/features/tools/budget/logic'
import { contactMatches, projectContactList } from '@/features/tools/contacts/logic'
import { parseAttendees } from '@/features/tools/meetings/logic'
import { parseItems } from '@/features/tools/templates/api'
import type { Contact } from '@/features/tools/types'

describe('tools registry', () => {
  it('keeps tools in tab order and drops duplicates', () => {
    expect(toggleTool(['meetings'], 'risks', true)).toEqual(['risks', 'meetings'])
    expect(toggleTool(['risks', 'meetings'], 'risks', false)).toEqual(['meetings'])
    expect(toggleTool(['risks'], 'risks', true)).toEqual(['risks'])
    expect(RECOMMENDED_TOOLS).toEqual(['risks', 'meetings'])
  })
})

describe('risks', () => {
  const r = (likelihood: number, impact: number, status: 'open' | 'closed' = 'open', type: 'risk' | 'issue' = 'risk') => ({
    likelihood,
    impact,
    score: likelihood * impact,
    status,
    type,
    created_at: '2026-12-01',
  })
  it('bands scores', () => {
    expect(riskLevel(4)).toBe('low')
    expect(riskLevel(5)).toBe('medium')
    expect(riskLevel(12)).toBe('medium')
    expect(riskLevel(15)).toBe('high')
    expect(isHighOpenRisk(r(4, 4))).toBe(true)
    expect(isHighOpenRisk(r(4, 4, 'closed'))).toBe(false)
  })
  it('counts the heat map by likelihood and impact', () => {
    const grid = heatCounts([r(5, 1), r(5, 1), r(1, 5)])
    expect(grid[4]?.[0]).toBe(2)
    expect(grid[0]?.[4]).toBe(1)
    expect(grid.flat().reduce((a, b) => a + b, 0)).toBe(3)
  })
  it('filters by status, type and heat-map cell, and sorts by score', () => {
    const list = [r(2, 2), r(5, 5, 'closed'), r(3, 4, 'open', 'issue')]
    expect(filterRisks(list, { status: 'open', type: 'all', cell: null })).toHaveLength(2)
    expect(filterRisks(list, { status: 'all', type: 'issue', cell: null })).toHaveLength(1)
    expect(filterRisks(list, { status: 'all', type: 'all', cell: { likelihood: 5, impact: 5 } })).toHaveLength(1)
    expect(sortRisks(list).map((x) => x.score)).toEqual([25, 12, 4])
  })
})

describe('budget', () => {
  const items = [
    { category: 'Venue', planned_amount: 5000, actual_amount: 5200, date: '2026-12-03' },
    { category: 'Catering', planned_amount: 3000, actual_amount: 1000, date: '2026-12-01' },
    { category: 'Venue', planned_amount: 500, actual_amount: 0, date: null },
    { category: 'Misc', planned_amount: 0, actual_amount: '250.50' as unknown as number, date: null },
  ]
  it('totals planned, actual and variance', () => {
    const t = budgetTotals(items)
    expect(t.planned).toBe(8500)
    expect(t.actual).toBeCloseTo(6450.5)
    expect(t.variance).toBeCloseTo(2049.5)
  })
  it('groups by category', () => {
    expect(byCategory(items)[0]).toEqual({ category: 'Venue', planned: 5500, actual: 5200 })
  })
  it('builds a running total by date, skipping undated spending', () => {
    expect(cumulativeSpend(items)).toEqual([
      { date: '2026-12-01', total: 1000 },
      { date: '2026-12-03', total: 6200 },
    ])
    expect(undatedSpendCount(items)).toBe(1)
  })
  it('reads amounts people type', () => {
    expect(parseAmount('$1,200.50')).toBe(1200.5)
    expect(parseAmount('')).toBe(0)
    expect(parseAmount('12.345')).toBeNull()
    expect(parseAmount('-5')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
  })
})

describe('contacts, meetings and templates', () => {
  const c = (id: string, name: string, project_id: string | null): Contact => ({
    id,
    name,
    project_id,
    role: '',
    organization: 'Acme',
    email: '',
    phone: '',
    notes: '',
    created_at: '',
    updated_at: '',
    created_by: null,
  })
  it('lists a project’s own and linked contacts by name', () => {
    const rows = projectContactList(
      [c('1', 'Zoe', 'p1'), c('2', 'Adam', null), c('3', 'Other', 'p2'), c('4', 'Unlinked', null)],
      [{ id: 'l1', project_id: 'p1', contact_id: '2', created_at: '' }],
      'p1',
    )
    expect(rows.map((r) => [r.contact.name, r.linkId])).toEqual([
      ['Adam', 'l1'],
      ['Zoe', null],
    ])
    expect(contactMatches(c('1', 'Zoe', null), 'acme')).toBe(true)
  })
  it('cleans up attendee lists', () => {
    expect(parseAttendees('Ann, Bob;  ann ,\nCarl  Smith')).toEqual(['Ann', 'Bob', 'Carl Smith'])
  })
  it('reads one template task per line, without bullets', () => {
    expect(parseItems('- Book venue\n\n2) Send invites\n[ ] Order food\n  ')).toEqual(['Book venue', 'Send invites', 'Order food'])
  })
})
