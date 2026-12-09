export type MetricDirection = 'up' | 'down'

export interface Metric {
  id: string
  project_id: string | null
  name: string
  unit: string
  target_value: number | string | null
  direction: MetricDirection
  pinned: boolean
  created_at: string
  updated_at: string
  created_by: string | null
}
export type MetricInput = Pick<Metric, 'project_id' | 'name' | 'unit' | 'target_value' | 'direction' | 'pinned'>
export type MetricPatch = Partial<Pick<Metric, 'name' | 'unit' | 'target_value' | 'direction' | 'pinned'>>

export interface MetricValue {
  id: string
  metric_id: string
  date: string
  value: number | string
  note: string
  logged_by: string | null
  created_at: string
  updated_at: string
}
export type MetricValueInput = Pick<MetricValue, 'metric_id' | 'date' | 'value' | 'note'>
