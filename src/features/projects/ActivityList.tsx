import { Link } from 'react-router-dom'
import { format, formatDistanceToNow, parseISO } from 'date-fns'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { personName, usePeople } from '@/features/people/usePeople'
import { useActivity } from './hooks'

/** Who did what, newest first. Pass a project id, or null for everything. */
export function ActivityList({ projectId, showProject = false, limit }: { projectId: string | null; showProject?: boolean; limit?: number }) {
  const { data: entries, isLoading, error } = useActivity(projectId)
  const { data: people } = usePeople()

  if (error) return <Alert tone="error">{error.message}</Alert>
  if (isLoading) return <Skeleton className="h-40" />
  if (!entries?.length) {
    return <p className="rounded border border-border bg-surface px-5 py-6 text-sm text-muted">{projectId ? 'No activity yet. Changes to this project will be listed here.' : 'No activity yet. Changes to projects and tasks will be listed here.'}</p>
  }
  return (
    <ol className="flex flex-col rounded border border-border bg-surface">
      {(limit ? entries.slice(0, limit) : entries).map((a) => {
        const when = parseISO(a.created_at)
        return (
          <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 border-b border-border px-5 py-3 text-sm last:border-0">
            <span className="font-semibold text-ink">{personName(people, a.actor)}</span>
            <span className="text-ink">{a.summary}</span>
            {showProject && a.project_name ? (
              a.project_id ? (
                <Link to={`/projects/${a.project_id}`} className="text-navy hover:underline">
                  {a.project_name}
                </Link>
              ) : (
                <span className="text-muted">{a.project_name}</span>
              )
            ) : null}
            <time dateTime={a.created_at} title={format(when, 'PPpp')} className="ml-auto text-[13px] whitespace-nowrap text-muted">
              {formatDistanceToNow(when, { addSuffix: true })}
            </time>
          </li>
        )
      })}
    </ol>
  )
}
