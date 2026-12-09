import { supabase } from '@/lib/supabase'
import type { Health } from '@/lib/health'
import type {
  ActivityEntry,
  Milestone,
  MilestoneChange,
  Project,
  ProjectInput,
  ProjectPatch,
  StatusUpdate,
} from './types'

/** Turn a Supabase error into a sentence a person can act on. */
export function friendlyDbError(error: { message: string; code?: string }): Error {
  const m = error.message
  if (m.includes('projects_dates_in_order')) return new Error('The target date must be on or after the start date.')
  if (m.includes('row-level security') || error.code === '42501') {
    return new Error('You do not have permission to do that. Your account may have been deactivated.')
  }
  if (m.includes('Failed to fetch')) return new Error('Could not reach the server. Check your connection and try again.')
  return new Error(m)
}

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw friendlyDbError(res.error)
  return res.data as T
}

export const projectsApi = {
  async list(): Promise<Project[]> {
    return check(await supabase.from('projects').select('*').order('name'))
  },
  async get(id: string): Promise<Project | null> {
    return check(await supabase.from('projects').select('*').eq('id', id).maybeSingle())
  },
  async create(input: ProjectInput): Promise<Project> {
    return check(await supabase.from('projects').insert(input).select().single())
  },
  async update(id: string, patch: ProjectPatch): Promise<Project> {
    return check(await supabase.from('projects').update(patch).eq('id', id).select().single())
  },
  async remove(id: string): Promise<void> {
    check(await supabase.from('projects').delete().eq('id', id))
  },

  async statusUpdates(projectId: string): Promise<StatusUpdate[]> {
    return check(
      await supabase.from('status_updates').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
    )
  },
  async postStatusUpdate(projectId: string, body: string, health: Health): Promise<StatusUpdate> {
    return check(
      await supabase
        .from('status_updates')
        .insert({ project_id: projectId, body, health_at_time: health })
        .select()
        .single(),
    )
  },
  async deleteStatusUpdate(id: string): Promise<void> {
    const res = check(await supabase.from('status_updates').delete().eq('id', id).select('id'))
    if (!res.length) throw new Error('Only the person who posted an update (or the admin) can delete it.')
  },

  async milestones(projectId: string): Promise<Milestone[]> {
    return check(
      await supabase.from('milestones').select('*').eq('project_id', projectId).order('date').order('name'),
    )
  },
  async allMilestones(): Promise<Milestone[]> {
    return check(await supabase.from('milestones').select('*').order('date'))
  },
  async allStatusUpdates(): Promise<StatusUpdate[]> {
    return check(await supabase.from('status_updates').select('*').order('created_at', { ascending: false }))
  },
  async milestoneChanges(milestoneIds: string[]): Promise<MilestoneChange[]> {
    if (!milestoneIds.length) return []
    return check(
      await supabase.from('milestone_changes').select('*').in('milestone_id', milestoneIds).order('created_at'),
    )
  },
  async addMilestone(projectId: string, name: string, date: string): Promise<Milestone> {
    return check(
      await supabase.from('milestones').insert({ project_id: projectId, name, date, original_date: date }).select().single(),
    )
  },
  async updateMilestone(id: string, patch: Partial<Pick<Milestone, 'name' | 'done'>>): Promise<void> {
    check(await supabase.from('milestones').update(patch).eq('id', id))
  },
  async moveMilestone(id: string, date: string, reason: string): Promise<void> {
    check(await supabase.rpc('move_milestone', { p_milestone: id, p_date: date, p_reason: reason }))
  },
  async deleteMilestone(id: string): Promise<void> {
    check(await supabase.from('milestones').delete().eq('id', id))
  },

  async activity(projectId: string | null, limit = 100): Promise<ActivityEntry[]> {
    let q = supabase.from('activity').select('*').order('created_at', { ascending: false }).limit(limit)
    if (projectId) q = q.eq('project_id', projectId)
    return check(await q)
  },
}
