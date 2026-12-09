/**
 * The code for each main page, loaded on demand. The router and the prefetching below share these,
 * so a page fetched early (on hover or while the browser is idle) is not downloaded again.
 */
export const loaders = {
  dashboard: () => import('@/features/dashboard/DashboardPage'),
  projects: () => import('@/features/projects/ProjectsPage'),
  project: () => import('@/features/projects/ProjectPage'),
  kanban: () => import('@/features/kanban/KanbanPage'),
  timeline: () => import('@/features/timeline/TimelinePage'),
  calendar: () => import('@/features/calendar/CalendarPage'),
  reports: () => import('@/features/reports/ReportsPage'),
  settings: () => import('@/features/settings/SettingsPage'),
  admin: () => import('@/features/admin/AdminPage'),
}

const byPath: Record<string, keyof typeof loaders> = {
  '/': 'dashboard',
  '/projects': 'projects',
  '/kanban': 'kanban',
  '/timeline': 'timeline',
  '/calendar': 'calendar',
  '/reports': 'reports',
  '/settings': 'settings',
  '/admin': 'admin',
}

const started = new Set<string>()

/** Starts downloading a page's code. Safe to call many times. */
export function prefetchRoute(path: string) {
  const name = path.startsWith('/projects/') ? 'project' : byPath[path]
  if (!name || started.has(name)) return
  started.add(name)
  loaders[name]().catch(() => started.delete(name))
}

interface NetworkInfo {
  saveData?: boolean
  effectiveType?: string
}

/**
 * After the first page has loaded, fetch the other main pages one at a time while the browser is idle,
 * so later clicks open instantly. Skipped when the user has asked to save data or is on a slow link.
 */
export function prefetchWhenIdle(paths: string[]): () => void {
  const connection = (navigator as Navigator & { connection?: NetworkInfo }).connection
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? '')) return () => {}
  const idle: (cb: () => void) => number = window.requestIdleCallback ?? ((cb) => window.setTimeout(cb, 1500))
  const cancel: (id: number) => void = window.cancelIdleCallback ?? window.clearTimeout
  const queue = [...paths]
  let id = 0
  const next = () => {
    const path = queue.shift()
    if (!path) return
    prefetchRoute(path)
    id = idle(next)
  }
  // Give the current page a head start before using the network for anything else.
  const timer = window.setTimeout(() => (id = idle(next)), 3000)
  return () => {
    window.clearTimeout(timer)
    cancel(id)
  }
}
