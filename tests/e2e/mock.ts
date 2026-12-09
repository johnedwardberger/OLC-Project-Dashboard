import { test as base, type Page } from '@playwright/test'

/** A signed-in admin and a small workspace, served by a fake Supabase so tests need no database. */
const ME = '00000000-0000-0000-0000-0000000000a1'
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ME, role: 'authenticated', exp: 4102444800, aud: 'authenticated' })}.sig`
const user = {
  id: ME,
  email: 'admin@example.com',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-12-01T00:00:00Z',
}
const session = { access_token: jwt, refresh_token: 'r', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user }

const project = (o: Record<string, unknown>) => ({
  description: '',
  client: '',
  sector: '',
  lead: ME,
  phase: 'Planning',
  health: 'on_track',
  start_date: '2026-11-01',
  target_date: '2027-03-31',
  tags: [],
  archived: false,
  enabled_tools: [],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  created_by: ME,
  ...o,
})
const task = (o: Record<string, unknown>) => ({
  description: '',
  assignee: ME,
  start_date: null,
  due_date: null,
  status: 'todo',
  status_changed_at: '2026-12-01T00:00:00Z',
  priority: 'med',
  sort_order: 1000,
  milestone_id: null,
  completed_at: null,
  created_at: '2026-12-01T00:00:00Z',
  ...o,
})

export const seed = () => ({
  profiles: [
    {
      id: ME,
      display_name: 'Alex Admin',
      email: 'admin@example.com',
      status: 'active',
      avatar_initials: 'AA',
      role: 'admin',
      must_change_password: false,
      last_seen_at: null,
      created_at: '',
      updated_at: '',
    },
    { id: 'p2', display_name: 'Pat Member', email: 'pat@example.com', status: 'active', avatar_initials: 'PM', role: 'member' },
  ],
  app_settings: [
    {
      workspace_name: 'Test Workspace',
      phase_names: ['Planning', 'Design', 'In progress', 'Review', 'Complete'],
      stale_update_days: 14,
      blocked_alert_days: 7,
      currency: 'USD',
      max_upload_mb: 50,
    },
  ],
  projects: [
    project({ id: 'w1', name: 'Website redesign', sector: 'National Engagement', phase: 'Design', health: 'at_risk', tags: ['web'] }),
    project({ id: 'a2', name: 'Annual audit', sector: 'OLC Administration', lead: 'p2', phase: 'In progress', tags: ['finance'] }),
  ],
  tasks: [
    task({ id: 't1', project_id: 'w1', title: 'Draft navigation options', status: 'doing', priority: 'high' }),
    task({ id: 't2', project_id: 'w1', title: 'Write homepage copy', sort_order: 2000 }),
    task({ id: 't3', project_id: 'a2', title: 'Collect bank statements', assignee: 'p2' }),
  ],
  status_updates: [],
  milestones: [],
  milestone_changes: [],
  activity: [],
  notes: [],
  files: [],
  metrics: [],
  metric_values: [],
  contacts: [],
  project_contacts: [],
  checklist_templates: [],
  template_items: [],
  risks: [],
  decisions: [],
  meetings: [],
  budget_items: [],
})

export interface Mock {
  data: ReturnType<typeof seed>
  /** Every write the app sent: "METHOD /rest/v1/table?query body". */
  writes: string[]
}

async function install(page: Page): Promise<Mock> {
  const mock: Mock = { data: seed(), writes: [] }
  await page.route('https://e2e-mock.supabase.co/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.pathname.startsWith('/auth/v1/user')) return route.fulfill({ json: user })
    if (url.pathname.startsWith('/realtime/')) return route.abort()
    const m = url.pathname.match(/\/rest\/v1\/(?:rpc\/)?(\w+)/)
    if (!m) return route.fulfill({ json: {} })
    const table = m[1] as keyof Mock['data']
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    if (req.method() !== 'GET' || url.pathname.includes('/rpc/')) {
      mock.writes.push(`${req.method()} ${url.pathname}${url.search} ${req.postData() ?? ''}`)
      const body = req.postData() ? JSON.parse(req.postData()!) : {}
      const row = { ...((mock.data[table] as object[] | undefined)?.[0] ?? {}), ...(Array.isArray(body) ? body[0] : body) }
      return route.fulfill({ json: single ? row : [row] })
    }
    let rows = (mock.data[table] ?? []) as Record<string, unknown>[]
    for (const [k, v] of url.searchParams) {
      if (v === 'is.null') rows = rows.filter((r) => r[k] == null)
      if (v.startsWith('eq.')) rows = rows.filter((r) => String(r[k]) === v.slice(3))
      if (v.startsWith('in.(')) {
        const set = v.slice(4, -1).split(',')
        rows = rows.filter((r) => set.includes(String(r[k])))
      }
    }
    return route.fulfill({ json: single ? (rows[0] ?? null) : rows })
  })
  await page.addInitScript((s) => localStorage.setItem('sb-e2e-mock-auth-token', JSON.stringify(s)), session)
  return mock
}

export const test = base.extend<{ mock: Mock }>({
  mock: async ({ page }, provide) => {
    await provide(await install(page))
  },
})
export { expect } from '@playwright/test'
