import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'

/** Which cached queries each table's changes affect. */
const affects: Record<string, string[][]> = {
  projects: [['projects'], ['activity']],
  status_updates: [['projects'], ['activity']],
  milestones: [['projects'], ['activity']],
  tasks: [['tasks'], ['activity']],
  notes: [['notes']],
  files: [['files']],
  activity: [['activity']],
}

/**
 * Keeps every open screen current: when anyone changes workspace data, the
 * affected queries refetch. Row Level Security applies to these messages too.
 */
export function useRealtimeSync(userId: string | undefined) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!userId) return
    const pending = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      for (const k of pending) void qc.invalidateQueries({ queryKey: JSON.parse(k) as string[] })
      pending.clear()
    }
    let channel = supabase.channel(`workspace-${userId}`)
    for (const table of Object.keys(affects)) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        for (const key of affects[table] ?? []) pending.add(JSON.stringify(key))
        clearTimeout(timer)
        timer = setTimeout(flush, 250)
      })
    }
    channel.subscribe()
    return () => {
      clearTimeout(timer)
      void supabase.removeChannel(channel)
    }
  }, [qc, userId])
}
