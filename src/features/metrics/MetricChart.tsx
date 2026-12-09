import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { format, parseISO } from 'date-fns'
import { ChartTooltip, DataTable, Legend } from '@/components/charts/ChartParts'
import { AXIS_TEXT, GRID, SERIES_1, SERIES_2, tickInterval } from '@/components/charts/theme'
import { formatMetric, num, type MetricPoint } from './logic'
import type { Metric } from './types'

const compactFormat = new Intl.NumberFormat('en-US', { notation: 'compact' })
const compactNumber = (v: number) => compactFormat.format(v)

interface Props {
  metric: Metric
  points: MetricPoint[]
  height?: number
  /** Small version for the Dashboard: no axes labels, no table. */
  mini?: boolean
}

/** Logged values as a line, with the target as a dashed line. */
export function MetricChart({ metric, points, height = 180, mini }: Props) {
  const target = num(metric.target_value)
  const fmt = (n: number) => formatMetric(n, metric.unit)
  const day = (d: string) => format(parseISO(d), 'MMM d')
  const last = points[points.length - 1]

  if (!points.length) {
    return (
      <p className="flex items-center justify-center text-[13px] text-muted" style={{ height: mini ? height : 80 }}>
        No values logged yet.
      </p>
    )
  }

  return (
    <figure className="flex flex-col gap-2">
      {!mini ? (
        <figcaption>
          <Legend
            items={[
              { label: metric.name, color: SERIES_1, kind: 'line' },
              ...(target !== null ? [{ label: `Target ${fmt(target)}`, color: SERIES_2, kind: 'dash' as const }] : []),
            ]}
          />
        </figcaption>
      ) : null}
      <div
        role="img"
        aria-label={`Line chart of ${metric.name}: ${points.length} values, latest ${fmt(last?.value ?? 0)} on ${last ? day(last.date) : ''}${target !== null ? `, target ${fmt(target)} (${metric.direction === 'up' ? 'higher' : 'lower'} is better)` : ''}.`}
        style={{ height }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={mini ? { top: 6, right: 6, bottom: 2, left: 6 } : { top: 6, right: 12, bottom: 0, left: -8 }}>
            {!mini ? <CartesianGrid vertical={false} stroke={GRID} /> : null}
            <XAxis
              dataKey="date"
              hide={mini}
              tickFormatter={day}
              tickLine={false}
              axisLine={{ stroke: GRID }}
              tick={{ fill: AXIS_TEXT, fontSize: 11 }}
              interval={tickInterval(points.length, 5)}
            />
            <YAxis
              hide={mini}
              domain={['auto', 'auto']}
              tickFormatter={compactNumber}
              tickLine={false}
              axisLine={false}
              tick={{ fill: AXIS_TEXT, fontSize: 11 }}
              width={48}
            />
            <Tooltip
              cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }}
              content={(p) => (
                <ChartTooltip active={p.active} payload={p.payload} label={p.label} fmt={fmt} labelFormat={(l) => format(parseISO(l), 'MMM d, yyyy')} />
              )}
            />
            {target !== null ? <ReferenceLine y={target} stroke={SERIES_2} strokeWidth={2} strokeDasharray="6 4" ifOverflow="extendDomain" /> : null}
            <Line
              type="monotone"
              dataKey="value"
              name={metric.name}
              stroke={SERIES_1}
              strokeWidth={2}
              dot={points.length <= 12 ? { r: 3, fill: SERIES_1, stroke: '#ffffff', strokeWidth: 2 } : false}
              activeDot={{ r: 4, fill: SERIES_1, stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {!mini ? (
        <DataTable
          caption={`Values logged for ${metric.name}`}
          head={['Date', 'Value']}
          rows={points.map((p, i) => [
            `${format(parseISO(p.date), 'MMM d, yyyy')}${points.filter((q) => q.date === p.date).length > 1 ? ` (${i + 1})` : ''}`,
            fmt(p.value),
          ])}
        />
      ) : null}
    </figure>
  )
}
