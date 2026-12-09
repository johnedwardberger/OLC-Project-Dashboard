import type { Contact, ProjectContact } from '../types'

export interface ProjectContactRow {
  contact: Contact
  /** Set when the contact comes from the directory through a link. */
  linkId: string | null
}

/** The project's own contacts plus the directory contacts linked to it, by name. */
export function projectContactList(contacts: Contact[], links: ProjectContact[], projectId: string): ProjectContactRow[] {
  const byId = new Map(contacts.map((c) => [c.id, c]))
  const rows: ProjectContactRow[] = contacts.filter((c) => c.project_id === projectId).map((c) => ({ contact: c, linkId: null }))
  for (const l of links) {
    if (l.project_id !== projectId) continue
    const c = byId.get(l.contact_id)
    if (c) rows.push({ contact: c, linkId: l.id })
  }
  return rows.sort((a, b) => a.contact.name.localeCompare(b.contact.name))
}

export function contactMatches(c: Pick<Contact, 'name' | 'organization' | 'role' | 'email'>, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [c.name, c.organization, c.role, c.email].some((v) => v.toLowerCase().includes(q))
}
