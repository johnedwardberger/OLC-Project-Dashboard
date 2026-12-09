import type { Health } from '@/lib/health'

export interface Project {
  id: string
  name: string
  description: string
  client: string
  /** Mission theme or sector the project sits under; '' means none. */
  sector: string
  lead: string | null
  phase: string
  health: Health
  start_date: string | null
  target_date: string | null
  tags: string[]
  archived: boolean
  enabled_tools: string[]
  created_at: string
  updated_at: string
  created_by: string | null
}

export type ProjectInput = Pick<Project, 'name' | 'description' | 'client' | 'sector' | 'lead' | 'phase' | 'start_date' | 'target_date' | 'tags'> & {
  health?: Health
}

export type ProjectPatch = Partial<Omit<Project, 'id' | 'created_at' | 'updated_at' | 'created_by'>>

export interface StatusUpdate {
  id: string
  project_id: string
  body: string
  health_at_time: Health
  author: string | null
  created_at: string
  updated_at: string
}

export interface Milestone {
  id: string
  project_id: string
  name: string
  original_date: string
  date: string
  done: boolean
  done_at: string | null
  created_at: string
}

export interface MilestoneChange {
  id: string
  milestone_id: string
  old_date: string
  new_date: string
  reason: string
  changed_by: string | null
  created_at: string
}

export interface ActivityEntry {
  id: string
  project_id: string | null
  project_name: string | null
  actor: string | null
  action: string
  entity_type: string
  entity_id: string | null
  summary: string
  created_at: string
}
