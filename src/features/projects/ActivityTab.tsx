import { ActivityList } from './ActivityList'

export function ActivityTab({ projectId }: { projectId: string }) {
  return (
    <section aria-labelledby="activity-heading" className="flex max-w-4xl flex-col gap-4">
      <h2 id="activity-heading" className="sr-only">
        Activity
      </h2>
      <ActivityList projectId={projectId} limit={20} />
      <p className="text-[13px] text-muted">Showing the 20 most recent changes.</p>
    </section>
  )
}
