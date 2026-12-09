import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { useTasks } from '@/features/tasks/hooks'
import { ProjectMetricsSection } from '@/features/metrics/MetricsPanel'
import { TaskFlowChart } from './TaskFlowChart'

/** The Overview's tracking block: task flow plus the project's metrics. Lazy-loaded to keep charts out of the main chunk. */
export default function ProjectTracking({ projectId }: { projectId: string }) {
  const { data: tasks, isLoading, error } = useTasks(projectId)
  return (
    <>
      <section aria-labelledby="flow-heading" className="flex flex-col gap-3">
        <h2 id="flow-heading" className="font-serif text-lg font-bold">
          Task flow
        </h2>
        <p className="-mt-2 text-[13px] text-muted">Tasks opened and completed each week over the last 12 weeks.</p>
        {error ? <Alert tone="error">{error.message}</Alert> : null}
        {isLoading ? (
          <Skeleton className="h-56" />
        ) : tasks?.length ? (
          <div className="rounded border border-border bg-surface p-4">
            <TaskFlowChart tasks={tasks} />
          </div>
        ) : (
          <p className="rounded border border-border bg-surface px-5 py-4 text-sm text-muted">No tasks yet. The chart fills in as tasks are added and completed.</p>
        )}
      </section>
      <ProjectMetricsSection projectId={projectId} />
    </>
  )
}
