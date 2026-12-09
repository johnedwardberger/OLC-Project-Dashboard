import { AlertTriangle, BookUser, ClipboardList, Gavel, NotebookTabs, Wallet, type LucideIcon } from 'lucide-react'

export type ToolKey = 'risks' | 'decisions' | 'meetings' | 'contacts' | 'budget' | 'templates'

export interface ToolDef {
  key: ToolKey
  label: string
  description: string
  icon: LucideIcon
}

/** In the order their tabs appear. */
export const TOOLS: ToolDef[] = [
  { key: 'risks', label: 'Risks', description: 'Risks and issues with a 5×5 heat map', icon: AlertTriangle },
  { key: 'decisions', label: 'Decisions', description: 'What was decided, why, and by whom', icon: Gavel },
  { key: 'meetings', label: 'Meetings', description: 'Dated meeting notes; action items become tasks', icon: NotebookTabs },
  { key: 'contacts', label: 'Contacts', description: 'Clients, vendors and stakeholders', icon: BookUser },
  { key: 'budget', label: 'Budget', description: 'Planned vs. actual spending with charts', icon: Wallet },
  { key: 'templates', label: 'Checklists', description: 'Add tasks from a saved checklist template', icon: ClipboardList },
]

export const RECOMMENDED_TOOLS: ToolKey[] = ['risks', 'meetings']

export function toolDef(key: string): ToolDef | undefined {
  return TOOLS.find((t) => t.key === key)
}

export function isToolOn(enabled: string[], key: ToolKey): boolean {
  return enabled.includes(key)
}

/** Switch one tool on or off, keeping the list in the standard order. */
export function toggleTool(enabled: string[], key: ToolKey, on: boolean): ToolKey[] {
  const set = new Set(enabled)
  if (on) set.add(key)
  else set.delete(key)
  return TOOLS.map((t) => t.key).filter((k) => set.has(k))
}
