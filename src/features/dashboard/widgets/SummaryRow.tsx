import { cn } from '@/lib/utils'
import type { Summary } from '../logic'

const tiles: { key: keyof Summary; label: string; text: string; dot?: string }[] = [
  { key: 'active', label: 'Active projects', text: 'text-ink' },
  { key: 'onTrack', label: 'On track', text: 'text-on-track', dot: 'bg-strip-green' },
  { key: 'atRisk', label: 'At risk', text: 'text-at-risk', dot: 'bg-strip-amber' },
  { key: 'offTrack', label: 'Off track', text: 'text-off-track', dot: 'bg-strip-red' },
  { key: 'overdueTasks', label: 'Overdue tasks', text: 'text-ink', dot: 'bg-strip-red' },
  { key: 'milestonesNext14', label: 'Milestones in 14 days', text: 'text-ink' },
]

/** White tiles; only the number and a small dot carry color. */
export function SummaryRow({ summary }: { summary: Summary }) {
  return (
    <section aria-label="Summary">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => {
          const value = summary[t.key]
          const quiet = value === 0 && t.key !== 'active'
          return (
            <div key={t.key} className="flex flex-col gap-1 rounded border border-border bg-surface px-4 py-3">
              <dt className="label-caps flex items-center gap-1.5">
                {t.dot ? <span aria-hidden="true" className={cn('size-1.5 rounded-full', quiet ? 'bg-strip-none' : t.dot)} /> : null}
                {t.label}
              </dt>
              <dd className={cn('font-serif text-[32px] leading-none font-normal', quiet ? 'text-muted' : t.text)}>{value}</dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}
