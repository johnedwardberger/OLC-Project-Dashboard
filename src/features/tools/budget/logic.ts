import type { BudgetItem } from '../types'

type Amounts = Pick<BudgetItem, 'planned_amount' | 'actual_amount'>

/** Supabase returns numeric columns as strings in some setups, so read them defensively. */
export const amount = (v: number | string | null | undefined): number => {
  const n = typeof v === 'string' ? Number(v) : (v ?? 0)
  return Number.isFinite(n) ? n : 0
}

export function budgetTotals(items: Amounts[]) {
  const planned = items.reduce((s, i) => s + amount(i.planned_amount), 0)
  const actual = items.reduce((s, i) => s + amount(i.actual_amount), 0)
  return { planned, actual, variance: planned - actual, spentPct: planned > 0 ? actual / planned : null }
}

export interface CategoryRow {
  category: string
  planned: number
  actual: number
}

/** Planned and actual per category, biggest planned first. */
export function byCategory(items: Pick<BudgetItem, 'category' | 'planned_amount' | 'actual_amount'>[]): CategoryRow[] {
  const map = new Map<string, CategoryRow>()
  for (const i of items) {
    const key = i.category.trim() || 'General'
    const row = map.get(key) ?? { category: key, planned: 0, actual: 0 }
    row.planned += amount(i.planned_amount)
    row.actual += amount(i.actual_amount)
    map.set(key, row)
  }
  return [...map.values()].sort((a, b) => b.planned - a.planned || a.category.localeCompare(b.category))
}

export interface SpendPoint {
  date: string
  total: number
}

/** Running total of actual spending by date. Items without a date or spending are left out. */
export function cumulativeSpend(items: Pick<BudgetItem, 'date' | 'actual_amount'>[]): SpendPoint[] {
  const perDay = new Map<string, number>()
  for (const i of items) {
    const a = amount(i.actual_amount)
    if (!i.date || a <= 0) continue
    perDay.set(i.date, (perDay.get(i.date) ?? 0) + a)
  }
  let total = 0
  return [...perDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, a]) => {
      total += a
      return { date, total }
    })
}

export function undatedSpendCount(items: Pick<BudgetItem, 'date' | 'actual_amount'>[]): number {
  return items.filter((i) => !i.date && amount(i.actual_amount) > 0).length
}

export function moneyFormatter(currency = 'USD', compact = false) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: compact ? 1 : 2,
      minimumFractionDigits: compact ? 0 : 2,
    })
  } catch {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
  }
}

/** "12.50" or "1,200" -> 12.5 / 1200; null when it isn't a valid amount. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, '')
  if (clean === '') return 0
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null
  const n = Number(clean)
  return n <= 999_999_999_999 ? n : null
}
