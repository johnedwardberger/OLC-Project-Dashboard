// Pure helpers for the Outlook (Microsoft Graph) integration. Unit-tested.

export interface OutlookConfig {
  clientId: string
  tenantId: string
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The Entra app settings from the build, or null when Outlook isn't set up. */
export function readOutlookConfig(clientId: unknown, tenantId: unknown): OutlookConfig | null {
  const c = typeof clientId === 'string' ? clientId.trim() : ''
  const t = typeof tenantId === 'string' ? tenantId.trim() : ''
  if (!GUID.test(c)) return null
  // A tenant can be a GUID or a domain such as contoso.onmicrosoft.com.
  if (!GUID.test(t) && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(t)) return null
  return { clientId: c, tenantId: t }
}

export interface GraphPerson {
  displayName?: string | null
  jobTitle?: string | null
  department?: string | null
  companyName?: string | null
  officeLocation?: string | null
  mail?: string | null
  userPrincipalName?: string | null
  scoredEmailAddresses?: { address?: string | null }[] | null
  phones?: { number?: string | null; type?: string | null }[] | null
  businessPhones?: string[] | null
  mobilePhone?: string | null
}

export interface PersonPick {
  name: string
  email: string
  role: string
  organization: string
  phone: string
}

/** One person from the People or Users API, shaped for the contact form. */
export function toPersonPick(p: GraphPerson, fallbackOrg = ''): PersonPick | null {
  const name = (p.displayName ?? '').trim()
  const email = (p.mail ?? p.scoredEmailAddresses?.[0]?.address ?? '').trim().toLowerCase()
  if (!name && !email) return null
  const phone = p.phones?.find((x) => x.type === 'business')?.number ?? p.phones?.[0]?.number ?? p.businessPhones?.[0] ?? p.mobilePhone ?? ''
  return {
    name: (name || email).slice(0, 200),
    email: email.slice(0, 320),
    role: (p.jobTitle ?? '').trim().slice(0, 200),
    organization: (p.companyName || p.department || fallbackOrg || '').trim().slice(0, 200),
    phone: (phone ?? '').trim().slice(0, 50),
  }
}

/** People and directory results merged, one per email (or name when there's no email). */
export function mergePeople(lists: PersonPick[][]): PersonPick[] {
  const seen = new Map<string, PersonPick>()
  for (const list of lists) {
    for (const p of list) {
      const key = p.email || p.name.toLowerCase()
      const prev = seen.get(key)
      // Keep the richer record when both APIs return the same person.
      if (!prev) seen.set(key, p)
      else seen.set(key, { ...prev, role: prev.role || p.role, organization: prev.organization || p.organization, phone: prev.phone || p.phone })
    }
  }
  return [...seen.values()]
}

/** Text for an OData $search: quotes and backslashes removed so the query stays valid. */
export function graphSearchTerm(q: string): string {
  return q.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)
}

export interface GraphEvent {
  id: string
  subject?: string | null
  start?: { dateTime?: string | null; timeZone?: string | null } | null
  end?: { dateTime?: string | null } | null
  isCancelled?: boolean | null
  organizer?: { emailAddress?: { name?: string | null; address?: string | null } | null } | null
  attendees?: { type?: string | null; emailAddress?: { name?: string | null; address?: string | null } | null }[] | null
  location?: { displayName?: string | null } | null
}

export interface MeetingPick {
  id: string
  title: string
  /** YYYY-MM-DD in the user's time zone (Graph already returned local times). */
  date: string
  time: string
  attendees: string[]
  location: string
}

/** A name for the attendee list. Commas are dropped because the list is comma-separated. */
const personLabel = (e: { name?: string | null; address?: string | null } | null | undefined) =>
  ((e?.name ?? '').trim() || (e?.address ?? '').trim()).replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)

/** A calendar event shaped for the Meetings tool: organizer first, rooms left out. */
export function toMeetingPick(e: GraphEvent): MeetingPick | null {
  const start = e.start?.dateTime ?? ''
  const date = start.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const people = [personLabel(e.organizer?.emailAddress), ...(e.attendees ?? []).filter((a) => a.type !== 'resource').map((a) => personLabel(a.emailAddress))]
  const seen = new Set<string>()
  const attendees = people.filter((p) => p && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase())).slice(0, 100)
  return {
    id: e.id,
    title: ((e.subject ?? '').trim() || 'Untitled meeting').slice(0, 300),
    date,
    time: start.slice(11, 16),
    attendees,
    location: (e.location?.displayName ?? '').trim(),
  }
}
