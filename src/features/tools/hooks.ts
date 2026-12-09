import { makeToolHooks } from './crud'
import type {
  BudgetInput,
  BudgetItem,
  ChecklistTemplate,
  Contact,
  ContactInput,
  Decision,
  DecisionInput,
  Meeting,
  MeetingInput,
  ProjectContact,
  Risk,
  RiskInput,
  TemplateItem,
} from './types'

export const risksApi = makeToolHooks<Risk, RiskInput>('risks', [
  { column: 'score', ascending: false },
  { column: 'created_at', ascending: true },
])
export const decisionsApi = makeToolHooks<Decision, DecisionInput>('decisions', [
  { column: 'decided_on', ascending: false },
  { column: 'created_at', ascending: false },
])
export const meetingsApi = makeToolHooks<Meeting, MeetingInput>('meetings', [
  { column: 'date', ascending: false },
  { column: 'created_at', ascending: false },
])
export const contactsApi = makeToolHooks<Contact, ContactInput>('contacts', [{ column: 'name', ascending: true }])
export const projectContactsApi = makeToolHooks<ProjectContact, Pick<ProjectContact, 'project_id' | 'contact_id'>>('project_contacts', [
  { column: 'created_at', ascending: true },
])
export const budgetApi = makeToolHooks<BudgetItem, BudgetInput>('budget_items', [
  { column: 'date', ascending: true },
  { column: 'created_at', ascending: true },
])
export const templatesApi = makeToolHooks<ChecklistTemplate, Pick<ChecklistTemplate, 'name' | 'description'>>('checklist_templates', [
  { column: 'name', ascending: true },
])
export const templateItemsApi = makeToolHooks<TemplateItem, Pick<TemplateItem, 'template_id' | 'title' | 'position'>>('template_items', [
  { column: 'position', ascending: true },
])
