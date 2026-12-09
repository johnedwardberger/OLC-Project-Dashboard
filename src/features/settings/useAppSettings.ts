import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export interface AppSettings {
  workspace_name: string
  phase_names: string[]
  stale_update_days: number
  blocked_alert_days: number
  currency: string
  max_upload_mb: number
}

export const DEFAULT_PHASES = ['Planning', 'Design', 'In progress', 'Review', 'Complete']

export function useAppSettings() {
  return useQuery({
    queryKey: ['app-settings'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<AppSettings> => {
      const { data, error } = await supabase
        .from('app_settings')
        .select('workspace_name, phase_names, stale_update_days, blocked_alert_days, currency, max_upload_mb')
        .single()
      if (error) throw new Error(error.message)
      return data as AppSettings
    },
  })
}

/** The phase list, plus any phase a project still uses after a rename. */
export function phaseOptions(settings: AppSettings | undefined, ...inUse: (string | undefined)[]): string[] {
  const list = [...(settings?.phase_names?.length ? settings.phase_names : DEFAULT_PHASES)]
  for (const p of inUse) if (p && !list.includes(p)) list.push(p)
  return list
}
