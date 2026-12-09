import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { format, parseISO } from 'date-fns'
import type { CategoryRow, SpendPoint } from './logic'

// Brand chart tones: navy is the primary series; the slate is the secondary one.
// Their lightness difference keeps them apart for color-blind readers; the slate
// is under 3:1 against white, so both charts carry a legend and a data table.
const ACTUAL = '#1e2b45'
const PLANNED = '#7f8ca6'
const GRID = '#ece9e2'
const AXIS_TEXT = '#5a5f69'

type Fmt = (n: number) => string

interface TipProps {
  active?: boolean
  payload?: readonly { dataKey?: unknown; name?: unknown; value?: unknown; color?: string }[]
  label?: unknown
  fmt: Fmt
  labelFormat?: (l: string) => string
}

function ChartTooltip({ active, payload, label, fmt, labelFormat }: TipProps) {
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

function Legend({ items }: { items: { label: string; color: string; kind?: 'swatch' | 'line' | 'dash' }[] }) {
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

function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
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

export function PlannedVsActualChart({ rows, fmt, compact }: { rows: CategoryRow[]; fmt: Fmt; compact: Fmt }) {
  const summary = rows.map((r) => `${r.category}: planned ${fmt(r.planned)}, actual ${fmt(r.actual)}`).join('; ')
  return (
    <figure className="flex flex-col gap-3 rounded border border-border bg-surface p-4">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="label-caps">Planned vs. actual by category</span>
        <Legend
          items={[
            { label: 'Planned', color: PLANNED },
            { label: 'Actual', color: ACTUAL },
          ]}
        />
      </figcaption>
      <div role="img" aria-label={`Bar chart of planned and actual amounts by category. ${summary}.`} className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="category" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS_TEXT, fontSize: 12 }} interval={0} />
            <YAxis tickFormatter={(v: number) => compact(v)} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 12 }} width={56} />
            <Tooltip cursor={{ fill: '#f7f6f2' }} content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} fmt={fmt} />} />
            <Bar dataKey="planned" name="Planned" fill={PLANNED} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            <Bar dataKey="actual" name="Actual" fill={ACTUAL} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Planned and actual amounts by category"
        head={['Category', 'Planned', 'Actual']}
        rows={rows.map((r) => [r.category, fmt(r.planned), fmt(r.actual)])}
      />
    </figure>
  )
}

export function CumulativeSpendChart({ points, budget, fmt, compact, undated }: { points: SpendPoint[]; budget: number; fmt: Fmt; compact: Fmt; undated: number }) {
  const day = (d: string) => format(parseISO(d), 'MMM d')
  const last = points[points.length - 1]
  return (
    <figure className="flex flex-col gap-3 rounded border border-border bg-surface p-4">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="label-caps">Spending over time</span>
        <Legend
          items={[
            { label: 'Spent to date', color: ACTUAL, kind: 'line' },
            ...(budget > 0 ? [{ label: 'Planned total', color: PLANNED, kind: 'dash' as const }] : []),
          ]}
        />
      </figcaption>
      {points.length ? (
        <div
          role="img"
          aria-label={`Line chart of spending to date, reaching ${fmt(last?.total ?? 0)} on ${last ? day(last.date) : ''}${budget > 0 ? `, against a planned total of ${fmt(budget)}` : ''}.`}
          className="h-64"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="date" tickFormatter={day} tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS_TEXT, fontSize: 12 }} minTickGap={24} />
              <YAxis
                domain={[0, 'auto']}
                tickFormatter={(v: number) => compact(v)}
                tickLine={false}
                axisLine={false}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                width={56}
              />
              <Tooltip cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }} content={(p) => (
                  <ChartTooltip active={p.active} payload={p.payload} label={p.label} fmt={fmt} labelFormat={(l) => format(parseISO(l), 'MMM d, yyyy')} />
                )} />
              {budget > 0 ? <ReferenceLine y={budget} stroke={PLANNED} strokeWidth={2} strokeDasharray="6 4" ifOverflow="extendDomain" /> : null}
              <Area
                type="stepAfter"
                dataKey="total"
                name="Spent to date"
                stroke={ACTUAL}
                strokeWidth={2}
                fill={ACTUAL}
                fillOpacity={0.08}
                dot={false}
                activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2, fill: ACTUAL }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted">Add a date and an actual amount to a line item to see spending over time.</p>
      )}
      {undated ? (
        <p className="text-[12px] text-muted">
          {undated} {undated === 1 ? 'item with spending has' : 'items with spending have'} no date, so {undated === 1 ? "it isn't" : "they aren't"} in this chart.
        </p>
      ) : null}
      {points.length ? (
        <DataTable caption="Spending to date" head={['Date', 'Spent to date']} rows={points.map((p) => [format(parseISO(p.date), 'MMM d, yyyy'), fmt(p.total)])} />
      ) : null}
    </figure>
  )
}
