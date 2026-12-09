import { AlertCircle, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { blockedDays } from '@/features/dashboard/logic'
import type { Task } from '@/features/tasks/types'
import { useBlockedLimit } from './alerts'

/** Shown beside a project with no recent status update. */
export function StaleFlag({ days, className }: { days?: number; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-sm border border-at-risk/30 px-1.5 py-px text-[12px] font-semibold text-at-risk', className)}
      title={days ? `No status update in ${days} days or more` : 'No recent status update'}
    >
      <Clock aria-hidden="true" strokeWidth={1.75} className="size-3" /> Stale
    </span>
  )
}

/** Shown on a task that has been Blocked for longer than the limit in Settings. */
export function BlockedFlag({ task, className }: { task: Pick<Task, 'status' | 'status_changed_at'>; className?: string }) {
  const limit = useBlockedLimit()
  return <BlockedFlagView task={task} limit={limit} className={className} />
}

/** The same flag with the limit passed in, for long lists that read the setting once. */
export function BlockedFlagView({ task, limit, className }: { task: Pick<Task, 'status' | 'status_changed_at'>; limit: number; className?: string }) {
  if (task.status !== 'blocked') return null
  const days = blockedDays(task)
  if (days === null || days < limit) return null
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-sm border border-off-track/30 px-1.5 py-px text-[12px] font-semibold whitespace-nowrap text-off-track', className)}
      title={`Blocked for ${days} days (the alert starts at ${limit})`}
    >
      <AlertCircle aria-hidden="true" strokeWidth={1.75} className="size-3" /> Blocked {days}d
      <span className="sr-only"> (blocked {days} days)</span>
    </span>
  )
}
