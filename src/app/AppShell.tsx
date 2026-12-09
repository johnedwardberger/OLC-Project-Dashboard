import { Suspense, useEffect, useState } from 'react'
import { Outlet, useMatches } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { PageSkeleton } from '@/components/FullPageSkeleton'
import { Sidebar } from './Sidebar'
import { UserMenu } from './UserMenu'
import { GlobalActionsProvider } from './commands/GlobalActions'
import { TopBarActions } from './commands/TopBarActions'
import { useRealtimeSync } from '@/lib/realtime'
import { prefetchWhenIdle } from './routeLoaders'
import { useAuth } from '@/features/auth/auth-context'
import { useAttention } from '@/features/dashboard/useDashboardData'

interface RouteHandle {
  title?: string
}

export function AppShell() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { profile } = useAuth()
  useRealtimeSync(profile?.id)
  const { count: attentionCount } = useAttention()
  const matches = useMatches()
  const title = [...matches]
    .reverse()
    .map((m) => (m.handle as RouteHandle | undefined)?.title)
    .find(Boolean)

  // Fetch the other main pages in the background once this one is up, so moving around feels instant.
  useEffect(() => prefetchWhenIdle(['/projects', '/projects/x', '/kanban', '/', '/timeline', '/calendar', '/reports', '/settings']), [])

  useEffect(() => {
    document.title = title ? `${title} · OLC Project Dashboard` : 'OLC Project Dashboard'
  }, [title])

  return (
    <GlobalActionsProvider>
      <div className="flex min-h-full">
        <a
          href="#main"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('main')?.focus()
          }}
          className="sr-only z-50 rounded bg-navy px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 md:block print:hidden">
          <Sidebar attentionCount={attentionCount} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-3 px-4 pt-4 md:px-8 md:pt-6 print:hidden">
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger
                className="flex size-10 items-center justify-center rounded border border-border bg-surface text-ink md:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" strokeWidth={1.5} className="size-5" />
              </SheetTrigger>
              <SheetContent>
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <Sidebar attentionCount={attentionCount} onNavigate={() => setDrawerOpen(false)} />
              </SheetContent>
            </Sheet>
            <div className="ml-auto flex items-center gap-2.5">
              <TopBarActions />
              <UserMenu />
            </div>
          </header>

          <main id="main" tabIndex={-1} className="flex-1 px-4 pt-2 pb-10 outline-none md:px-8 print:p-0">
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </GlobalActionsProvider>
  )
}
