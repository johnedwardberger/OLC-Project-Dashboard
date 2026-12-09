import type { JSONContent } from '@tiptap/react'

interface Base {
  id: string
  created_at: string
  updated_at: string
  created_by: string | null
}

export type RiskType = 'risk' | 'issue'
export type RiskStatus = 'open' | 'closed'

export interface Risk extends Base {
  project_id: string
  title: string
  type: RiskType
  likelihood: number
  impact: number
  score: number
  owner: string | null
  mitigation: string
  status: RiskStatus
  closed_at: string | null
}
export type RiskInput = Pick<Risk, 'project_id' | 'title' | 'type' | 'likelihood' | 'impact' | 'owner' | 'mitigation' | 'status'>

export interface Decision extends Base {
  project_id: string
  decision: string
  rationale: string
  decided_by: string
  decided_on: string
}
export type DecisionInput = Pick<Decision, 'project_id' | 'decision' | 'rationale' | 'decided_by' | 'decided_on'>

export interface Meeting extends Base {
  project_id: string
  date: string
  title: string
  attendees: string[]
  notes: JSONContent
  notes_text: string
}
export type MeetingInput = Pick<Meeting, 'project_id' | 'date' | 'title'> & Partial<Pick<Meeting, 'attendees' | 'notes' | 'notes_text'>>

export interface Contact extends Base {
  project_id: string | null
  name: string
  role: string
  organization: string
  email: string
  phone: string
  notes: string
}
export type ContactInput = Pick<Contact, 'project_id' | 'name' | 'role' | 'organization' | 'email' | 'phone' | 'notes'>

export interface ProjectContact {
  id: string
  project_id: string
  contact_id: string
  created_at: string
}

export interface BudgetItem extends Base {
  project_id: string
  category: string
  description: string
  planned_amount: number
  actual_amount: number
  date: string | null
}
export type BudgetInput = Pick<BudgetItem, 'project_id' | 'category' | 'description' | 'planned_amount' | 'actual_amount' | 'date'>

export interface ChecklistTemplate extends Base {
  name: string
  description: string
}
export interface TemplateItem extends Base {
  template_id: string
  title: string
  position: number
}
