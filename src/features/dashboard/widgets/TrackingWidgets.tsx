import { Link } from 'react-router-dom'
import type { Task } from '@/features/tasks/types'
import { TaskFlowChart } from '@/features/tracking/TaskFlowChart'
import { PinnedMetrics } from '@/features/metrics/MetricsPanel'
import { Widget } from './Widget'

/** Charts load separately from the rest of the Dashboard; see DashboardPage. */
export default function TrackingWidgets({ tasks }: { tasks: Task[] }) {
  return (
    <>
      <Widget id="w-task-flow" title="Task flow">
        <div className="rounded border border-border bg-surface p-4">
          <p className="mb-3 text-[13px] text-muted">Tasks opened and completed each week, last 12 weeks</p>
          <TaskFlowChart tasks={tasks} />
        </div>
      </Widget>
      <Widget
        id="w-metrics"
        title="Key metrics"
        action={
          <Link to="/metrics" className="text-[13px] font-semibold text-navy hover:underline">
            All metrics
          </Link>
        }
      >
        <PinnedMetrics />
      </Widget>
    </>
  )
}
