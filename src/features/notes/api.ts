import { supabase } from '@/lib/supabase'
import { friendlyDbError } from '@/features/projects/api'
import type { Note, NotePatch } from './types'

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw friendlyDbError(res.error)
  return res.data as T
}

export const notesApi = {
  async list(projectId: string): Promise<Note[]> {
    return check(await supabase.from('notes').select('*').eq('project_id', projectId).order('updated_at', { ascending: false }))
  },
  async create(projectId: string): Promise<Note> {
    return check(await supabase.from('notes').insert({ project_id: projectId }).select().single())
  },
  async update(id: string, patch: NotePatch): Promise<Note> {
    return check(await supabase.from('notes').update(patch).eq('id', id).select().single())
  },
  async remove(id: string): Promise<void> {
    check(await supabase.from('notes').delete().eq('id', id))
  },
}
