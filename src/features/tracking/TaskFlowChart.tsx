import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip, DataTable, Legend } from '@/components/charts/ChartParts'
import { AXIS_TEXT, GRID, SERIES_1, SERIES_2 } from '@/components/charts/theme'
import type { Task } from '@/features/tasks/types'
import { openTaskCount, taskFlow } from './taskFlow'

const count = (n: number) => String(n)

/** Tasks opened vs. completed per week over the last 12 weeks, plus how many are open now. */
export function TaskFlowChart({ tasks, height = 200 }: { tasks: Task[]; height?: number }) {
  const rows = useMemo(() => taskFlow(tasks), [tasks])
  const open = openTaskCount(tasks)
  const opened = rows.reduce((s, r) => s + r.opened, 0)
  const completed = rows.reduce((s, r) => s + r.completed, 0)

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-end justify-between gap-3">
        <p className="flex items-baseline gap-2">
          <span className="font-serif text-3xl text-ink tabular-nums">{open}</span>
          <span className="text-[13px] text-muted">open now</span>
        </p>
        <Legend
          items={[
            { label: `Opened (${opened})`, color: SERIES_2 },
            { label: `Completed (${completed})`, color: SERIES_1 },
          ]}
        />
      </figcaption>
      <div
        role="img"
        aria-label={`Column chart of tasks opened and completed each week for the last 12 weeks: ${opened} opened and ${completed} completed in total. ${open} tasks are open now.`}
        style={{ height }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -16 }} barGap={2} barCategoryGap="25%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS_TEXT, fontSize: 11 }} interval="preserveStartEnd" minTickGap={16} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 11 }} width={40} />
            <Tooltip
              cursor={{ fill: '#f7f6f2' }}
              content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} fmt={count} labelFormat={(l) => `Week of ${l}`} />}
            />
            <Bar dataKey="opened" name="Opened" fill={SERIES_2} radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
            <Bar dataKey="completed" name="Completed" fill={SERIES_1} radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Tasks opened and completed per week"
        head={['Week of', 'Opened', 'Completed']}
        rows={rows.map((r) => [r.label, String(r.opened), String(r.completed)])}
      />
    </figure>
  )
}
