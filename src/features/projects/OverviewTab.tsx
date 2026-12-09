import { lazy, Suspense, useState } from 'react'
import { WhenVisible } from '@/components/WhenVisible'
import { MessageSquare, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { HealthBadge } from '@/components/HealthBadge'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { formatDate } from '@/lib/format'
import { format, parseISO } from 'date-fns'
import { useAuth } from '@/features/auth/auth-context'
import { isAdmin } from '@/lib/permissions'
import { personName, usePeople } from '@/features/people/usePeople'
import { useDeleteStatusUpdate, useStatusUpdates } from './hooks'
import { MilestonesSection } from './MilestonesSection'
import { OpenRisksSection } from '@/features/tools/risks/OpenRisksSection'
import { RecommendedToolsBanner } from '@/features/tools/ToolsControls'
import type { Project, StatusUpdate } from './types'

const ProjectTracking = lazy(() => import('@/features/tracking/ProjectTracking'))

export function OverviewTab({ project, onPostUpdate, onChooseTools }: { project: Project; onPostUpdate: () => void; onChooseTools: () => void }) {
  return (
    <div className="flex max-w-4xl flex-col gap-10">
      <RecommendedToolsBanner project={project} onChoose={onChooseTools} />
      <section aria-labelledby="about-heading" className="flex flex-col gap-2">
        <h2 id="about-heading" className="label-caps font-sans">
          About
        </h2>
        {project.description ? (
          <p className="text-[15px] whitespace-pre-wrap text-ink">{project.description}</p>
        ) : (
          <p className="text-sm text-muted">No description yet. Use Edit to add one.</p>
        )}
      </section>
      <MilestonesSection projectId={project.id} />
      {project.enabled_tools.includes('risks') ? <OpenRisksSection projectId={project.id} /> : null}
      <WhenVisible placeholder={<Skeleton className="h-56" aria-label="Loading tracking charts" />}>
        <Suspense fallback={<Skeleton className="h-56" aria-label="Loading tracking charts" />}>
          <ProjectTracking projectId={project.id} />
        </Suspense>
      </WhenVisible>
      <StatusUpdatesSection project={project} onPostUpdate={onPostUpdate} />
    </div>
  )
}

function StatusUpdatesSection({ project, onPostUpdate }: { project: Project; onPostUpdate: () => void }) {
  const { data: updates, isLoading, error } = useStatusUpdates(project.id)
  const { data: people } = usePeople()
  const { profile } = useAuth()
  const remove = useDeleteStatusUpdate(project.id)
  const [deleting, setDeleting] = useState<StatusUpdate | null>(null)

  return (
    <section aria-labelledby="updates-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="updates-heading" className="font-serif text-lg font-bold">
          Status updates
        </h2>
        {updates?.length ? (
          <Button variant="secondary" size="sm" onClick={onPostUpdate}>
            Post status update
          </Button>
        ) : null}
      </div>
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? (
        <Skeleton className="h-28" />
      ) : !updates?.length ? (
        <div className="flex flex-col items-start gap-3 rounded border border-border bg-surface px-5 py-6">
          <p className="text-sm text-muted">No status updates yet. A short weekly update keeps everyone informed and records the project's health over time.</p>
          <Button size="sm" onClick={onPostUpdate}>
            <MessageSquare aria-hidden="true" strokeWidth={1.5} /> Post the first update
          </Button>
        </div>
      ) : (
        <ol className="flex flex-col rounded border border-border bg-surface">
          {updates.map((u) => {
            const mine = u.author === profile?.id
            return (
              <li key={u.id} className="flex flex-col gap-2 border-b border-border px-5 py-4 last:border-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <HealthBadge health={u.health_at_time} />
                  <span className="text-[13px] font-semibold text-ink">{personName(people, u.author)}</span>
                  <time dateTime={u.created_at} className="text-[13px] text-muted" title={format(parseISO(u.created_at), 'PPpp')}>
                    {formatDate(u.created_at)}
                  </time>
                  {mine || isAdmin(profile) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto h-7 px-2 text-muted"
                      aria-label="Delete this status update"
                      onClick={() => setDeleting(u)}
                    >
                      <Trash2 aria-hidden="true" strokeWidth={1.5} />
                    </Button>
                  ) : null}
                </div>
                <p className="text-[15px] whitespace-pre-wrap text-ink">{u.body}</p>
              </li>
            )
          })}
        </ol>
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => (!o ? setDeleting(null) : undefined)}
        title="Delete this status update?"
        description="It will be removed from the project's history. The project's current health stays as it is."
        confirmLabel="Delete update"
        onConfirm={async () => {
          if (!deleting) return
          await remove.mutateAsync(deleting.id)
          toast.success('Status update deleted.')
        }}
      />
    </section>
  )
}
