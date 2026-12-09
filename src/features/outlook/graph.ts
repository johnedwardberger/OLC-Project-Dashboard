// Microsoft Graph, read-only, signed in as the person using the dashboard (delegated permissions).
// Loaded only when someone uses an Outlook feature, so the sign-in library stays out of the main
// bundle. Tokens live in this browser tab's session storage and are never sent to Supabase.
import { InteractionRequiredAuthError, PublicClientApplication, type AccountInfo } from '@azure/msal-browser'
import { graphSearchTerm, mergePeople, toMeetingPick, toPersonPick, type GraphEvent, type GraphPerson, type MeetingPick, type PersonPick } from './logic'
import { outlookConfig } from './config'

export const SCOPES = {
  people: ['People.Read', 'User.ReadBasic.All'],
  calendar: ['Calendars.Read'],
}

let app: Promise<PublicClientApplication> | null = null

function msal(): Promise<PublicClientApplication> {
  const cfg = outlookConfig
  if (!cfg) return Promise.reject(new Error('Outlook is not set up for this workspace yet. See the README.'))
  app ??= (async () => {
    const pca = new PublicClientApplication({
      auth: {
        clientId: cfg.clientId,
        authority: `https://login.microsoftonline.com/${cfg.tenantId}`,
        redirectUri: new URL('auth-redirect.html', window.location.origin + import.meta.env.BASE_URL).href,
      },
      cache: { cacheLocation: 'sessionStorage' },
    })
    await pca.initialize()
    return pca
  })()
  return app
}

async function token(scopes: string[]): Promise<string> {
  const pca = await msal()
  const account: AccountInfo | undefined = pca.getActiveAccount() ?? pca.getAllAccounts()[0]
  if (account) {
    try {
      return (await pca.acquireTokenSilent({ scopes, account })).accessToken
    } catch (e) {
      if (!(e instanceof InteractionRequiredAuthError)) throw e
    }
  }
  try {
    const res = await pca.acquireTokenPopup({ scopes, prompt: account ? undefined : 'select_account' })
    pca.setActiveAccount(res.account)
    return res.accessToken
  } catch (e) {
    throw new Error(signInMessage(e), { cause: e })
  }
}

function signInMessage(e: unknown): string {
  const code = (e as { errorCode?: string }).errorCode
  const text = String((e as Error | undefined)?.message ?? '')
  if (code === 'popup_window_error' || code === 'empty_window_error')
    return 'Your browser blocked the Microsoft sign-in window. Allow pop-ups for this site and try again.'
  if (code === 'user_cancelled') return 'Microsoft sign-in was cancelled.'
  if (text.includes('AADSTS65001') || text.includes('consent'))
    return 'Your organization needs an admin to approve this app for Outlook first. Ask IT to follow the "Outlook setup" steps in the README.'
  return 'Could not sign in to Microsoft. Try again.'
}

async function graph<T>(path: string, scopes: string[], headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(`https://graph.microsoft.com/v1.0${path}`, { headers: { Authorization: `Bearer ${await token(scopes)}`, ...headers } })
  if (res.status === 403) throw new Error('Microsoft says you do not have access to this. Ask IT to check the app’s permissions.')
  if (!res.ok) throw new Error('Outlook did not answer. Try again in a moment.')
  return (await res.json()) as T
}

/** People you work with (People API) plus anyone in the company directory, by name or email. */
export async function searchPeople(query: string): Promise<PersonPick[]> {
  const q = graphSearchTerm(query)
  if (q.length < 2) return []
  const select = 'displayName,jobTitle,department,companyName,scoredEmailAddresses,phones'
  const [people, users] = await Promise.all([
    graph<{ value: GraphPerson[] }>(`/me/people?$search="${encodeURIComponent(q)}"&$top=15&$select=${select}`, SCOPES.people),
    graph<{ value: GraphPerson[] }>(
      `/users?$search=${encodeURIComponent(`"displayName:${q}" OR "mail:${q}"`)}&$top=15&$select=displayName,mail,userPrincipalName`,
      SCOPES.people,
      { ConsistencyLevel: 'eventual' },
    ).catch(() => ({ value: [] as GraphPerson[] })),
  ])
  const pick = (list: GraphPerson[]) => list.map((p) => toPersonPick(p)).filter((p): p is PersonPick => Boolean(p))
  return mergePeople([pick(people.value), pick(users.value)])
}

/** Your Outlook calendar between two dates (YYYY-MM-DD), in your time zone, oldest first. */
export async function listMeetings(from: string, to: string): Promise<MeetingPick[]> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const params = new URLSearchParams({
    startDateTime: `${from}T00:00:00`,
    endDateTime: `${to}T23:59:59`,
    $select: 'subject,start,end,organizer,attendees,location,isCancelled',
    $orderby: 'start/dateTime',
    $top: '100',
  })
  const res = await graph<{ value: GraphEvent[] }>(`/me/calendarView?${params}`, SCOPES.calendar, { Prefer: `outlook.timezone="${tz}"` })
  return res.value
    .filter((e) => !e.isCancelled)
    .map(toMeetingPick)
    .filter((m): m is MeetingPick => Boolean(m))
}

export async function signOutOfMicrosoft(): Promise<void> {
  const pca = await msal()
  const account = pca.getActiveAccount() ?? pca.getAllAccounts()[0]
  if (account) await pca.clearCache({ account })
}
