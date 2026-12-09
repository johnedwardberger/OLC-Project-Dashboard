import { makeToolHooks } from '@/features/tools/crud'
import { seriesFor } from './logic'
import type { Metric, MetricInput, MetricPatch, MetricValue, MetricValueInput } from './types'

/** metricsApi.useList(projectId) lists one project's metrics; useList(null) lists every metric. */
export const metricsApi = makeToolHooks<Metric, MetricInput, MetricPatch>('metrics', [{ column: 'name', ascending: true }])

/** All logged values (the list is small: a few values per metric per week). */
export const metricValuesApi = makeToolHooks<MetricValue, MetricValueInput, Partial<Pick<MetricValue, 'date' | 'value' | 'note'>>>('metric_values', [
  { column: 'date', ascending: true },
  { column: 'created_at', ascending: true },
])

/** Values for one metric, from the shared values query. */
export function useMetricSeries(metricId: string) {
  const { data } = metricValuesApi.useList(null)
  return seriesFor(metricId, data ?? [])
}
