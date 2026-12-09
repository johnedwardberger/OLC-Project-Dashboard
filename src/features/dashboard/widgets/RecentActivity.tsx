import { ActivityList } from '@/features/projects/ActivityList'
import { Widget } from './Widget'

export function RecentActivity() {
  return (
    <Widget id="w-activity" title="Recent activity">
      <ActivityList projectId={null} showProject limit={12} />
    </Widget>
  )
}
