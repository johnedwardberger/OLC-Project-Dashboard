import { useMemo } from 'react'
import { useAllStatusUpdates, useProjects } from '@/features/projects/hooks'
import { useAppSettings } from '@/features/settings/useAppSettings'
import { isStale, latestUpdates } from '@/features/dashboard/logic'

/** Ids of projects with no status update within the stale threshold (Settings). */
export function useStaleProjects(): Set<string> {
  const { data: projects } = useProjects()
  const { data: updates } = useAllStatusUpdates()
  const { data: settings } = useAppSettings()
  return useMemo(() => {
    const out = new Set<string>()
    if (!projects || !updates) return out
    const last = latestUpdates(updates)
    const days = settings?.stale_update_days ?? 14
    const complete = settings?.phase_names?.[settings.phase_names.length - 1]
    for (const p of projects) if (isStale(p, last.get(p.id)?.created_at, days, new Date(), complete)) out.add(p.id)
    return out
  }, [projects, updates, settings])
}

export function useBlockedLimit(): number {
  const { data: settings } = useAppSettings()
  return settings?.blocked_alert_days ?? 7
}
