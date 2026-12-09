import { cn } from '@/lib/utils'
import { IMPACT_LABELS, LIKELIHOOD_LABELS, heatCounts, levelStyles, riskLevel } from './logic'
import type { Risk } from '../types'

interface Props {
  risks: Pick<Risk, 'likelihood' | 'impact'>[]
  selected?: { likelihood: number; impact: number } | null
  /** Leave out for a read-only map, such as in reports. */
  onSelect?: (cell: { likelihood: number; impact: number } | null) => void
  caption?: string
  compact?: boolean
}

/**
 * 5×5 grid: likelihood up the side (most likely at the top), impact along the
 * bottom. Each cell shows how many risks sit there. Clicking a cell filters.
 */
export function RiskHeatMap({ risks, selected, onSelect, caption = 'Open risks by likelihood and impact', compact }: Props) {
  const counts = heatCounts(risks)
  const rows = [5, 4, 3, 2, 1]
  const cols = [1, 2, 3, 4, 5]
  const cellSize = compact ? 'h-9' : 'h-12'

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="label-caps">{caption}</figcaption>
      <div className="flex gap-2">
        <div className="flex w-5 items-center justify-center">
          <span className="-rotate-90 text-[11px] font-semibold tracking-[0.08em] whitespace-nowrap text-muted uppercase">Likelihood</span>
        </div>
        <div className="flex-1">
          <table className="w-full table-fixed border-separate border-spacing-1">
            <caption className="sr-only">
              {caption}. Rows are likelihood from 5 (almost certain) to 1 (rare); columns are impact from 1 (minimal) to 5 (severe).
            </caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">Likelihood</th>
                {cols.map((i) => (
                  <th key={i} scope="col">
                    Impact {i}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l}>
                  <th scope="row" className="w-6 pr-1 text-right text-[12px] font-normal text-muted" title={LIKELIHOOD_LABELS[l - 1]}>
                    {l}
                  </th>
                  {cols.map((i) => {
                    const n = counts[l - 1]?.[i - 1] ?? 0
                    const level = riskLevel(l * i)
                    const s = levelStyles[level]
                    const isSel = selected?.likelihood === l && selected.impact === i
                    const label = `Likelihood ${l} (${LIKELIHOOD_LABELS[l - 1]}), impact ${i} (${IMPACT_LABELS[i - 1]}), ${s.label.toLowerCase()} score ${l * i}: ${n} ${n === 1 ? 'risk' : 'risks'}`
                    const content = (
                      <span className={cn('text-[15px] tabular-nums', n ? cn('font-semibold', s.text) : 'text-muted/50')}>{n || '·'}</span>
                    )
                    return (
                      <td key={i} className="p-0">
                        {onSelect ? (
                          <button
                            type="button"
                            aria-label={label}
                            aria-pressed={isSel}
                            title={label}
                            onClick={() => onSelect(isSel ? null : { likelihood: l, impact: i })}
                            className={cn(
                              'flex w-full items-center justify-center rounded-sm border transition-colors',
                              cellSize,
                              s.cell,
                              isSel ? 'border-navy ring-2 ring-navy ring-inset' : 'border-transparent hover:border-ink/30',
                            )}
                          >
                            {content}
                          </button>
                        ) : (
                          <div className={cn('flex w-full items-center justify-center rounded-sm', cellSize, s.cell)} title={label}>
                            <span className="sr-only">{label}</span>
                            <span aria-hidden="true">{content}</span>
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
              <tr>
                <td />
                {cols.map((i) => (
                  <td key={i} className="pt-0.5 text-center text-[12px] text-muted" title={IMPACT_LABELS[i - 1]}>
                    {i}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <p className="text-center text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">Impact</p>
        </div>
      </div>
    </figure>
  )
}
