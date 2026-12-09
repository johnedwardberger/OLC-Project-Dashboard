import { useMemo, lazy, Suspense } from 'react'
import { WhenVisible } from '@/components/WhenVisible'
import { Link } from 'react-router-dom'
import { FolderKanban } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { SampleProjectButton } from '@/features/projects/SampleProjectButton'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { useAuth } from '@/features/auth/auth-context'
import { formatLongDay, greeting } from '@/lib/format'
import { summarize } from './logic'
import { useAttention, useDashboardData } from './useDashboardData'
import { SummaryRow } from './widgets/SummaryRow'
import { ProjectCards } from './widgets/ProjectCards'
import { NeedsAttention } from './widgets/NeedsAttention'
import { ThisWeek } from './widgets/ThisWeek'
import { RecentActivity } from './widgets/RecentActivity'

// The chart library is large, so the chart widgets load after the rest of the page.
const TrackingWidgets = lazy(() => import('./widgets/TrackingWidgets'))

export default function DashboardPage() {
  const { profile } = useAuth()
  const firstName = profile?.display_name.split(/\s+/)[0] ?? ''
  const now = new Date()
  const data = useDashboardData()
  const attention = useAttention()
  const summary = useMemo(() => summarize(data.projects, data.tasks, data.milestones), [data.projects, data.tasks, data.milestones])
  const staleDays = data.settings?.stale_update_days ?? 14
  const blockedDays = data.settings?.blocked_alert_days ?? 7
  const phases = data.settings?.phase_names
  const hasProjects = data.projects.some((p) => !p.archived)

  return (
    <>
      <PageHeader title={`${greeting(now)}${firstName ? `, ${firstName}` : ''}`} subtitle={formatLongDay(now)} />
      {data.error ? <Alert tone="error">{data.error.message}</Alert> : null}
      {data.isLoading ? (
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading the dashboard">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[76px]" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <Skeleton className="h-80 lg:col-span-2" />
            <Skeleton className="h-80" />
          </div>
        </div>
      ) : !hasProjects ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create a project and its health, milestones and tasks show up here. A sample project lets you explore first; delete it when you're done."
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button asChild>
                <Link to="/projects">Go to Projects</Link>
              </Button>
              <SampleProjectButton />
            </div>
          }
        />
      ) : (
        <div className="flex flex-col gap-8">
          <SummaryRow summary={summary} />
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-8 lg:col-span-2">
              <ProjectCards
                projects={data.projects}
                tasks={data.tasks}
                milestones={data.milestones}
                updates={data.updates}
                staleDays={staleDays}
                completePhase={phases?.[phases.length - 1]}
              />
              <WhenVisible placeholder={<Skeleton className="h-72" aria-label="Loading charts" />}>
                <Suspense fallback={<Skeleton className="h-72" aria-label="Loading charts" />}>
                  <TrackingWidgets tasks={data.tasks} />
                </Suspense>
              </WhenVisible>
              <RecentActivity />
            </div>
            {/* On phones, what needs attention comes first. */}
            <div className="order-first flex min-w-0 flex-col gap-8 lg:order-none">
              <NeedsAttention items={attention.items} projects={data.projects} staleDays={staleDays} blockedDays={blockedDays} />
              <ThisWeek projects={data.projects} tasks={data.tasks} milestones={data.milestones} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
