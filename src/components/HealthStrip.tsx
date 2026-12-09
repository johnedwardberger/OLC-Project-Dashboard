import { format } from 'date-fns'
import { healthLabel } from '@/lib/health'
import { cn } from '@/lib/utils'
import type { StripCell } from '@/features/dashboard/logic'

const fill = { on_track: 'bg-strip-green', at_risk: 'bg-strip-amber', off_track: 'bg-strip-red' } as const

function describe(c: StripCell): string {
  const week = `Week of ${format(c.weekStart, 'MMM d')}`
  if (!c.update) return `${week}: no update`
  const body = c.update.body.length > 140 ? `${c.update.body.slice(0, 140)}…` : c.update.body
  return `${week}: ${healthLabel(c.health)} (${format(new Date(c.update.created_at), 'MMM d')}). ${body}`
}

/** 12 small blocks, oldest on the left. Hover shows the week, health and update. */
export function HealthStrip({ cells, className }: { cells: StripCell[]; className?: string }) {
  return (
    <ol aria-label="Health over the last 12 weeks" className={cn('flex gap-[3px]', className)}>
      {cells.map((c) => (
        <li key={c.weekStart.toISOString()} title={describe(c)} className={cn('h-3.5 flex-1 rounded-[2px]', c.health ? fill[c.health] : 'bg-strip-none/50')}>
          <span className="sr-only">{describe(c)}</span>
        </li>
      ))}
    </ol>
  )
}
