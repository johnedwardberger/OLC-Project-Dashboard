import type { Risk } from '../types'

export const LIKELIHOOD_LABELS = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'] as const
export const IMPACT_LABELS = ['Minimal', 'Minor', 'Moderate', 'Major', 'Severe'] as const

export type RiskLevel = 'low' | 'medium' | 'high'

/** 1–4 low, 5–12 medium, 15–25 high. */
export function riskLevel(score: number): RiskLevel {
  if (score >= 15) return 'high'
  if (score >= 5) return 'medium'
  return 'low'
}

export const levelStyles: Record<RiskLevel, { label: string; text: string; dot: string; cell: string }> = {
  high: { label: 'High', text: 'text-off-track', dot: 'bg-strip-red', cell: 'bg-off-track-tint' },
  medium: { label: 'Medium', text: 'text-at-risk', dot: 'bg-strip-amber', cell: 'bg-at-risk-tint' },
  low: { label: 'Low', text: 'text-on-track', dot: 'bg-strip-green', cell: 'bg-on-track-tint' },
}

export function isHighOpenRisk(r: Pick<Risk, 'status' | 'score'>): boolean {
  return r.status === 'open' && riskLevel(r.score) === 'high'
}

/** counts[likelihood - 1][impact - 1] of the given risks. */
export function heatCounts(risks: Pick<Risk, 'likelihood' | 'impact'>[]): number[][] {
  const grid = Array.from({ length: 5 }, () => Array<number>(5).fill(0))
  for (const r of risks) {
    const row = grid[r.likelihood - 1]
    if (row && r.impact >= 1 && r.impact <= 5) row[r.impact - 1] = (row[r.impact - 1] ?? 0) + 1
  }
  return grid
}

export interface RiskFilters {
  status: 'open' | 'closed' | 'all'
  type: 'all' | 'risk' | 'issue'
  cell: { likelihood: number; impact: number } | null
}

export const defaultRiskFilters: RiskFilters = { status: 'open', type: 'all', cell: null }

export function filterRisks<T extends Pick<Risk, 'status' | 'type' | 'likelihood' | 'impact'>>(risks: T[], f: RiskFilters): T[] {
  return risks.filter(
    (r) =>
      (f.status === 'all' || r.status === f.status) &&
      (f.type === 'all' || r.type === f.type) &&
      (!f.cell || (r.likelihood === f.cell.likelihood && r.impact === f.cell.impact)),
  )
}

/** Highest score first; ties go to the oldest. */
export function sortRisks<T extends Pick<Risk, 'score' | 'created_at'>>(risks: T[]): T[] {
  return [...risks].sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at))
}
