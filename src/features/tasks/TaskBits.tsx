import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { priorityLabel } from './logic'
import type { TaskPriority } from './types'

/** Priority as text plus an arrow; high is the only one with color. */
export function PriorityLabel({ priority, className }: { priority: TaskPriority; className?: string }) {
  const Icon = priority === 'high' ? ArrowUp : priority === 'low' ? ArrowDown : Minus
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap',
        priority === 'high' ? 'text-off-track' : 'text-muted',
        className,
      )}
    >
      <Icon aria-hidden="true" strokeWidth={2} className="size-3" />
      {priorityLabel(priority)}
    </span>
  )
}
