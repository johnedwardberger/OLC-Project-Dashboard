import { lazy } from 'react'
import { createHashRouter, Navigate } from 'react-router-dom'
import { AppShell } from './AppShell'
import { RedirectIfSignedIn, RequireAdmin, RequireAuth } from './guards'

const SignInPage = lazy(() => import('@/features/auth/SignInPage'))
const ForgotPasswordPage = lazy(() => import('@/features/auth/ForgotPasswordPage'))
const SetPasswordPage = lazy(() => import('@/features/auth/SetPasswordPage'))
const DeactivatedPage = lazy(() => import('@/features/auth/DeactivatedPage'))
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'))
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'))
const ImportPage = lazy(() => import('@/features/import/ImportPage'))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'))
const NotFoundPage = lazy(() => import('./NotFoundPage'))
const AdminPage = lazy(() => import('@/features/admin/AdminPage'))
const ProjectsPage = lazy(() => import('@/features/projects/ProjectsPage'))
const MetricsPage = lazy(() => import('@/features/metrics/MetricsPanel'))
const KanbanPage = lazy(() => import('@/features/kanban/KanbanPage'))
const TimelinePage = lazy(() => import('@/features/timeline/TimelinePage'))
const CalendarPage = lazy(() => import('@/features/calendar/CalendarPage'))
const ProjectPage = lazy(() => import('@/features/projects/ProjectPage'))

export function buildRouter(initialRoute?: string, linkError?: string) {
  const router = createHashRouter([
    {
      element: <RedirectIfSignedIn />,
      children: [
        { path: '/sign-in', element: <SignInPage /> },
        { path: '/forgot-password', element: <ForgotPasswordPage /> },
      ],
    },
    { path: '/deactivated', element: <DeactivatedPage /> },
    // Reached from emailed links; the session was stored before the router mounted.
    { path: '/reset-password', element: <SetPasswordPage variant="reset" /> },
    { path: '/set-password', element: <SetPasswordPage variant="invite" /> },
    {
      element: <RequireAuth />,
      children: [
        { path: '/change-password', element: <SetPasswordPage variant="forced" /> },
        {
          element: <AppShell />,
          children: [
            { path: '/', element: <DashboardPage />, handle: { title: 'Dashboard' } },
            { path: '/projects', element: <ProjectsPage />, handle: { title: 'Projects' } },
            { path: '/projects/:projectId/*', element: <ProjectPage />, handle: { title: 'Project' } },
            { path: '/kanban', element: <KanbanPage />, handle: { title: 'Kanban' } },
            { path: '/timeline', element: <TimelinePage />, handle: { title: 'Timeline' } },
            { path: '/calendar', element: <CalendarPage />, handle: { title: 'Calendar' } },
            { path: '/metrics', element: <MetricsPage />, handle: { title: 'Metrics' } },
            { path: '/reports', element: <ReportsPage />, handle: { title: 'Reports' } },
            { path: '/import', element: <ImportPage />, handle: { title: 'Import' } },
            { path: '/settings', element: <SettingsPage />, handle: { title: 'Settings' } },
            {
              element: <RequireAdmin />,
              children: [{ path: '/admin/*', element: <AdminPage />, handle: { title: 'Admin' } }],
            },
            { path: '*', element: <NotFoundPage />, handle: { title: 'Not found' } },
          ],
        },
      ],
    },
    { path: '/index.html', element: <Navigate to="/" replace /> },
  ])

  if (linkError) {
    void router.navigate('/sign-in', { replace: true, state: { linkError } })
  } else if (initialRoute) {
    void router.navigate(initialRoute, { replace: true })
  }
  return router
}
