import { supabase } from '@/lib/supabase'
import { friendlyDbError } from '@/features/projects/api'
import type { Task, TaskInput, TaskPatch } from './types'

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) {
    if (res.error.message.includes('tasks_dates_in_order')) throw new Error('The due date must be on or after the start date.')
    throw friendlyDbError(res.error)
  }
  return res.data as T
}

export const tasksApi = {
  async list(projectId: string | null): Promise<Task[]> {
    let q = supabase.from('tasks').select('*').order('sort_order').order('created_at')
    if (projectId) q = q.eq('project_id', projectId)
    return check(await q)
  },
  async create(input: TaskInput): Promise<Task> {
    return check(await supabase.from('tasks').insert(input).select().single())
  },
  async update(id: string, patch: TaskPatch): Promise<Task> {
    return check(await supabase.from('tasks').update(patch).eq('id', id).select().single())
  },
  async remove(id: string): Promise<void> {
    check(await supabase.from('tasks').delete().eq('id', id))
  },
}
