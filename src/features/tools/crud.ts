import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { friendlyDbError } from '@/features/projects/api'

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw friendlyDbError(res.error)
  return res.data as T
}

export const toolKey = (table: string, projectId: string | null) => ['tool', table, projectId ?? 'all'] as const

interface Order {
  column: string
  ascending: boolean
}

/**
 * List, add, change and delete hooks for one project-scoped tool table.
 * Lists refresh after each change, and the activity feed with them.
 */
export function makeToolHooks<Row extends { id: string }, Input extends object, Patch extends object = Partial<Input>>(
  table: string,
  orders: Order[],
) {
  async function list(projectId: string | null): Promise<Row[]> {
    let q = supabase.from(table).select('*')
    if (projectId) q = q.eq('project_id', projectId)
    for (const o of orders) q = q.order(o.column, { ascending: o.ascending })
    return check(await q)
  }

  function useRefresh(projectId: string | null) {
    const qc = useQueryClient()
    return () => {
      void qc.invalidateQueries({ queryKey: ['tool', table] })
      if (projectId) void qc.invalidateQueries({ queryKey: ['activity'] })
    }
  }

  return {
    list,
    useList(projectId: string | null, enabled = true) {
      return useQuery({ queryKey: toolKey(table, projectId), queryFn: () => list(projectId), enabled })
    },
    useCreate(projectId: string | null) {
      const refresh = useRefresh(projectId)
      return useMutation({
        mutationFn: async (input: Input): Promise<Row> => check(await supabase.from(table).insert(input).select().single()),
        onSuccess: refresh,
      })
    },
    useUpdate(projectId: string | null) {
      const refresh = useRefresh(projectId)
      return useMutation({
        mutationFn: async ({ id, patch }: { id: string; patch: Patch }): Promise<Row> =>
          check(await supabase.from(table).update(patch).eq('id', id).select().single()),
        onSuccess: refresh,
      })
    },
    useRemove(projectId: string | null) {
      const refresh = useRefresh(projectId)
      return useMutation({
        mutationFn: async (id: string): Promise<void> => {
          check(await supabase.from(table).delete().eq('id', id))
        },
        onSuccess: refresh,
      })
    },
  }
}
