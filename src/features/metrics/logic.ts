import type { Metric, MetricValue } from './types'

export const num = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'string' ? Number(v) : v
  return Number.isFinite(n) ? n : null
}

export interface MetricPoint {
  date: string
  value: number
  note: string
}

/** One metric's values in date order. */
export function seriesFor(metricId: string, values: MetricValue[]): MetricPoint[] {
  return values
    .filter((v) => v.metric_id === metricId)
    .map((v) => ({ date: v.date, value: num(v.value) ?? 0, note: v.note, created: v.created_at }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.created.localeCompare(b.created))
    .map(({ date, value, note }) => ({ date, value, note }))
}

export type TargetStatus = 'met' | 'not_met' | 'no_target' | 'no_data'

/** Whether the latest value meets the target, given which direction is good. */
export function targetStatus(metric: Pick<Metric, 'target_value' | 'direction'>, latest: number | null | undefined): TargetStatus {
  const target = num(metric.target_value)
  if (latest === null || latest === undefined) return 'no_data'
  if (target === null) return 'no_target'
  return (metric.direction === 'up' ? latest >= target : latest <= target) ? 'met' : 'not_met'
}

/** Change from the previous value, and whether that change is good. */
export function lastChange(points: MetricPoint[], direction: Metric['direction']): { delta: number; good: boolean } | null {
  const last = points[points.length - 1]
  const prev = points[points.length - 2]
  if (!last || !prev) return null
  const delta = last.value - prev.value
  return { delta, good: delta === 0 ? true : direction === 'up' ? delta > 0 : delta < 0 }
}

export function formatMetric(value: number | null, unit = ''): string {
  if (value === null) return '—'
  const text = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
  if (!unit) return text
  if (unit === '%') return `${text}%`
  if (unit === '$') return `$${text}`
  return `${text} ${unit}`
}

/** "1,200.5" -> 1200.5; null when it isn't a number. Negative values are allowed. */
export function parseMetricValue(text: string): number | null {
  const clean = text.replace(/[,\s$%]/g, '')
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null
  return Number(clean)
}
