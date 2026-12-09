/** Shared pieces for Recharts charts: palette, tooltip, legend and the table view every chart offers. */
import type { Fmt } from './theme'

interface TipProps {
  active?: boolean
  payload?: readonly { dataKey?: unknown; name?: unknown; value?: unknown; color?: string }[]
  label?: unknown
  fmt: Fmt
  labelFormat?: (l: string) => string
}

export function ChartTooltip({ active, payload, label, fmt, labelFormat }: TipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded border border-border bg-surface px-3 py-2 text-[13px]">
      <p className="mb-1 font-semibold text-ink">{labelFormat ? labelFormat(String(label)) : String(label)}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-ink">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{String(p.name)}</span>
          <span className="ml-auto pl-3 font-semibold tabular-nums">{fmt(Number(p.value))}</span>
        </p>
      ))}
    </div>
  )
}

export function Legend({ items }: { items: { label: string; color: string; kind?: 'swatch' | 'line' | 'dash' }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted" aria-hidden="true">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          {i.kind === 'dash' ? (
            <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: i.color }} />
          ) : i.kind === 'line' ? (
            <span className="h-0.5 w-4 rounded" style={{ background: i.color }} />
          ) : (
            <span className="size-2.5 rounded-sm" style={{ background: i.color }} />
          )}
          {i.label}
        </li>
      ))}
    </ul>
  )
}

export function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <details className="text-[13px]">
      <summary className="cursor-pointer text-muted hover:text-ink">Show data as a table</summary>
      <table className="mt-2 w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border">
            {head.map((h, i) => (
              <th key={h} scope="col" className={i ? 'label-caps py-1.5 text-right font-sans' : 'label-caps py-1.5 font-sans'}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b border-border last:border-0">
              {r.map((c, i) => (
                <td key={i} className={i ? 'py-1.5 text-right tabular-nums' : 'py-1.5'}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

