import { useMemo } from 'react'
import { useAllMilestones, useAllStatusUpdates, useProjects } from '@/features/projects/hooks'
import { useTasks } from '@/features/tasks/hooks'
import { useAppSettings } from '@/features/settings/useAppSettings'
import { attentionCount, needsAttention } from './logic'

/** Everything the dashboard widgets read. Queries are shared, so widgets can call this freely. */
export function useDashboardData() {
  const projects = useProjects()
  const tasks = useTasks(null)
  const milestones = useAllMilestones()
  const updates = useAllStatusUpdates()
  const settings = useAppSettings()
  const queries = [projects, tasks, milestones, updates, settings]
  return {
    projects: projects.data ?? [],
    tasks: tasks.data ?? [],
    milestones: milestones.data ?? [],
    updates: updates.data ?? [],
    settings: settings.data,
    isLoading: queries.some((q) => q.isLoading),
    error: queries.find((q) => q.error)?.error ?? null,
  }
}

export function useAttention() {
  const d = useDashboardData()
  const items = useMemo(
    () =>
      needsAttention(d.projects, d.tasks, d.milestones, d.updates, {
        stale_update_days: d.settings?.stale_update_days ?? 14,
        blocked_alert_days: d.settings?.blocked_alert_days ?? 7,
        phase_names: d.settings?.phase_names,
      }),
    [d.projects, d.tasks, d.milestones, d.updates, d.settings],
  )
  return { items, count: d.isLoading ? 0 : attentionCount(items), isLoading: d.isLoading }
}
