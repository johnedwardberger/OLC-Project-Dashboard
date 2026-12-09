import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import { risksApi } from '../hooks'
import { levelStyles, riskLevel, sortRisks } from './logic'

/** The top open risks, shown on a project's Overview when the Risks tool is on. */
export function OpenRisksSection({ projectId }: { projectId: string }) {
  const { data: risks } = risksApi.useList(projectId)
  const { data: people } = usePeople()
  const open = sortRisks((risks ?? []).filter((r) => r.status === 'open'))
  const top = open.slice(0, 5)

  return (
    <section aria-labelledby="open-risks-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="open-risks-heading" className="font-serif text-lg font-bold">
          Open risks
        </h2>
        <Link to="risks" className="text-[13px] font-semibold text-navy hover:underline">
          {open.length > top.length ? `All ${open.length} open risks` : 'Risks log'}
        </Link>
      </div>
      {top.length ? (
        <ul className="rounded border border-border bg-surface">
          {top.map((r) => {
            const s = levelStyles[riskLevel(r.score)]
            return (
              <li key={r.id} className="flex items-center gap-3 border-b border-border px-5 py-3 last:border-0">
                <span className={cn('inline-flex w-12 shrink-0 items-center gap-1.5 font-semibold tabular-nums', s.text)}>
                  <span aria-hidden="true" className={cn('size-2 rounded-full', s.dot)} />
                  {r.score}
                  <span className="sr-only">({s.label} score)</span>
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{r.title}</span>
                <span className="shrink-0 text-[13px] text-muted">{r.owner ? personName(people, r.owner) : 'No owner'}</span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="rounded border border-border bg-surface px-5 py-4 text-sm text-muted">No open risks.</p>
      )}
    </section>
  )
}
