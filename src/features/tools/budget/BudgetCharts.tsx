import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { format, parseISO } from 'date-fns'
import type { CategoryRow, SpendPoint } from './logic'
import { ChartTooltip, DataTable, Legend } from '@/components/charts/ChartParts'
import { ACTUAL, AXIS_TEXT, GRID, PLANNED, tickInterval, type Fmt } from '@/components/charts/theme'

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

export function CumulativeSpendChart({
  points,
  budget,
  fmt,
  compact,
  undated,
}: {
  points: SpendPoint[]
  budget: number
  fmt: Fmt
  compact: Fmt
  undated: number
}) {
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
              <XAxis
                dataKey="date"
                tickFormatter={day}
                tickLine={false}
                axisLine={{ stroke: GRID }}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                interval={tickInterval(points.length)}
              />
              <YAxis
                domain={[0, 'auto']}
                tickFormatter={(v: number) => compact(v)}
                tickLine={false}
                axisLine={false}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                width={56}
              />
              <Tooltip
                cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }}
                content={(p) => (
                  <ChartTooltip active={p.active} payload={p.payload} label={p.label} fmt={fmt} labelFormat={(l) => format(parseISO(l), 'MMM d, yyyy')} />
                )}
              />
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
          {undated} {undated === 1 ? 'item with spending has' : 'items with spending have'} no date, so {undated === 1 ? "it isn't" : "they aren't"} in this
          chart.
        </p>
      ) : null}
      {points.length ? (
        <DataTable
          caption="Spending to date"
          head={['Date', 'Spent to date']}
          rows={points.map((p) => [format(parseISO(p.date), 'MMM d, yyyy'), fmt(p.total)])}
        />
      ) : null}
    </figure>
  )
}
