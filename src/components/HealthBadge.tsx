import { healthLabel, healthStyles, type Health } from '@/lib/health'
import { cn } from '@/lib/utils'

/** Subtle badge: tinted text, a hairline outline and a dot. The label is always shown. */
export function HealthBadge({ health, className }: { health: Health; className?: string }) {
  const s = healthStyles[health]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-px text-[12px] font-semibold whitespace-nowrap',
        s.text,
        s.tint,
        s.border,
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', s.dot)} />
      {healthLabel(health)}
    </span>
  )
}
