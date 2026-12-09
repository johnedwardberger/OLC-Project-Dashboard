import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, GanttChart } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { formatDate } from '@/lib/format'
import { healthLabel } from '@/lib/health'
import { daysSlipped, slipLabel } from '@/lib/milestones'
import { cn } from '@/lib/utils'
import { useAllMilestones, useMoveMilestone, useProjects, useUpdateProject } from '@/features/projects/hooks'
import { MoveMilestoneDialog } from '@/features/projects/MoveMilestoneDialog'
import type { Milestone, Project } from '@/features/projects/types'
import { useTasks, useUpdateTask } from '@/features/tasks/hooks'
import { TaskDialog } from '@/features/tasks/TaskDialog'
import { byBoardOrder, statusLabel } from '@/features/tasks/logic'
import type { Task } from '@/features/tasks/types'
import { ZOOMS, dayOffset, parseDay, pxPerDay, ticks, timelineRange, type Zoom } from './scale'
import { TimelineBar } from './TimelineBar'

const LABEL_W = 240
const healthFill = { on_track: 'bg-strip-green', at_risk: 'bg-strip-amber', off_track: 'bg-strip-red' } as const
const taskFill = { todo: 'bg-navy/45', doing: 'bg-navy/80', blocked: 'bg-strip-red', done: 'bg-strip-none' } as const

export default function TimelinePage() {
  const { data: projects, isLoading: lp, error: ep } = useProjects()
  const { data: tasks, isLoading: lt } = useTasks(null)
  const { data: milestones, isLoading: lm } = useAllMilestones()
  const updateProject = useUpdateProject()
  const updateTask = useUpdateTask()
  const moveMilestone = useMoveMilestone()
  const [zoom, setZoom] = useState<Zoom>('week')
  // null = not touched yet: small workspaces start expanded.
  const [expandedState, setExpanded] = useState<Set<string> | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [movingMs, setMovingMs] = useState<{ m: Milestone; date: string } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const today = useMemo(() => new Date(), [])

  const live = useMemo(
    () =>
      (projects ?? [])
        .filter((p) => !p.archived)
        .sort((a, b) => (a.start_date ?? a.target_date ?? '9999').localeCompare(b.start_date ?? b.target_date ?? '9999') || a.name.localeCompare(b.name)),
    [projects],
  )
  const liveIds = useMemo(() => new Set(live.map((p) => p.id)), [live])
  const expanded = expandedState ?? (live.length <= 3 ? liveIds : new Set<string>())
  const liveTasks = useMemo(() => (tasks ?? []).filter((t) => liveIds.has(t.project_id)), [tasks, liveIds])
  const liveMs = useMemo(() => (milestones ?? []).filter((m) => liveIds.has(m.project_id)), [milestones, liveIds])

  const range = useMemo(
    () =>
      timelineRange(
        [...live.flatMap((p) => [p.start_date, p.target_date]), ...liveMs.flatMap((m) => [m.date, m.original_date]), ...liveTasks.flatMap((t) => [t.start_date, t.due_date])],
        today,
        zoom,
      ),
    [live, liveMs, liveTasks, today, zoom],
  )
  const ppd = pxPerDay(zoom)
  const totalDays = dayOffset(range.end, range.start)
  const width = totalDays * ppd
  const tk = useMemo(() => ticks(range, zoom), [range, zoom])
  const xOf = (iso: string) => {
    const d = parseDay(iso)
    return d ? dayOffset(d, range.start) * ppd : 0
  }
  const todayX = dayOffset(today, range.start) * ppd

  // Keep today in view when the page opens or the zoom changes.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = Math.max(0, todayX - (el.clientWidth - LABEL_W) / 3)
  }, [todayX, lp])

  const toggle = (id: string) =>
    setExpanded(() => {
      const n = new Set(expanded)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const commitProject = (p: Project, start: string, end: string) => {
    const before = { start_date: p.start_date, target_date: p.target_date }
    const patch = {
      ...(p.start_date ? { start_date: start } : {}),
      ...(p.target_date ? { target_date: end } : {}),
    }
    if (!p.start_date && p.target_date) patch.target_date = end
    updateProject.mutate(
      { id: p.id, patch },
      {
        onSuccess: () =>
          toast.success(`${p.name}: ${formatDate(patch.start_date ?? p.start_date)}${p.start_date && p.target_date ? ' – ' : ''}${formatDate(patch.target_date ?? p.target_date)}`, {
            action: { label: 'Undo', onClick: () => updateProject.mutate({ id: p.id, patch: before }) },
          }),
      },
    )
  }

  const commitTask = (t: Task, start: string, end: string) => {
    const before = { start_date: t.start_date, due_date: t.due_date }
    const patch = t.start_date && t.due_date ? { start_date: start, due_date: end } : t.due_date ? { due_date: end } : { start_date: start }
    updateTask.mutate(
      { id: t.id, patch },
      {
        onSuccess: () =>
          toast.success(`Moved "${t.title}".`, {
            action: { label: 'Undo', onClick: () => updateTask.mutate({ id: t.id, patch: before }) },
          }),
      },
    )
  }


  const loading = lp || lt || lm

  return (
    <>
      <PageHeader
        title="Timeline"
        subtitle="Drag a bar to move its dates, or drag either end to change one date."
        actions={
          <>
            <div role="group" aria-label="Zoom" className="inline-flex rounded border border-border bg-surface p-0.5">
              {ZOOMS.map((z) => (
                <button
                  key={z.value}
                  type="button"
                  aria-pressed={zoom === z.value}
                  onClick={() => setZoom(z.value)}
                  className={cn('h-8 rounded-sm px-3 text-[13px] font-semibold', zoom === z.value ? 'bg-navy text-white' : 'text-muted hover:text-ink')}
                >
                  {z.label}
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="h-9"
              onClick={() => {
                const el = scroller.current
                if (el) el.scrollTo({ left: Math.max(0, todayX - (el.clientWidth - LABEL_W) / 3), behavior: 'smooth' })
              }}
            >
              Today
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="h-9"
              onClick={() => setExpanded(expanded.size ? new Set() : new Set(live.map((p) => p.id)))}
            >
              {expanded.size ? 'Collapse all' : 'Expand all'}
            </Button>
          </>
        }
      />
      <p id="timeline-help" className="sr-only">
        Use the left and right arrow keys to move by a day, with Shift to move by a week. Press Enter to open.
      </p>
      {ep ? <Alert tone="error">{ep.message}</Alert> : null}
      {loading ? (
        <Skeleton className="h-96" />
      ) : !live.length ? (
        <EmptyState
          icon={GanttChart}
          title="Nothing to show yet"
          description="Projects with start and target dates appear here as bars you can drag."
          action={
            <Button asChild>
              <Link to="/projects">Go to Projects</Link>
            </Button>
          }
        />
      ) : (
        <div ref={scroller} className="relative overflow-x-auto rounded border border-border bg-surface">
          <div style={{ width: LABEL_W + width }} className="relative">
            {/* Header */}
            <div className="flex border-b border-border">
              <div style={{ width: LABEL_W }} className="label-caps sticky left-0 z-20 flex shrink-0 items-end border-r border-border bg-surface px-4 pb-2">
                Project
              </div>
              <div className="relative h-12" style={{ width }}>
                {tk.top.map((t) => (
                  <div key={'t' + t.key} className="absolute top-0 h-6 truncate border-l border-border px-1.5 pt-1 text-[12px] font-semibold text-ink" style={{ left: t.offset * ppd, width: t.days * ppd }}>
                    {t.label}
                  </div>
                ))}
                {tk.bottom.map((t) => (
                  <div key={'b' + t.key} className="absolute top-6 h-6 truncate border-l border-border/70 px-1 pt-1 text-[11px] text-muted" style={{ left: t.offset * ppd, width: t.days * ppd }}>
                    {t.days * ppd >= 18 ? t.label : ''}
                  </div>
                ))}
              </div>
            </div>

            {/* Body */}
            <div className="relative">
              {/* Grid lines and today */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0" style={{ left: LABEL_W, width }}>
                {tk.bottom.map((t) => (
                  <div key={'g' + t.key} className="absolute inset-y-0 border-l border-border/50" style={{ left: t.offset * ppd }} />
                ))}
                <div className="absolute inset-y-0 z-10 w-px bg-navy" style={{ left: todayX + ppd / 2 }}>
                  <span className="absolute top-0 left-1 rounded-sm bg-navy px-1 text-[10px] font-semibold text-white">Today</span>
                </div>
              </div>

              <ul aria-label="Projects on the timeline">
                {live.map((p) => {
                  const open = expanded.has(p.id)
                  const ms = liveMs.filter((m) => m.project_id === p.id).sort((a, b) => a.date.localeCompare(b.date))
                  const ts = liveTasks
                    .filter((t) => t.project_id === p.id && (t.start_date || t.due_date))
                    .sort((a, b) => (a.start_date ?? a.due_date ?? '').localeCompare(b.start_date ?? b.due_date ?? '') || byBoardOrder(a, b))
                  const start = p.start_date ?? p.target_date
                  const end = p.target_date ?? p.start_date
                  return (
                    <li key={p.id} className="border-b border-border last:border-0">
                      <Row
                        label={
                          <div className="flex min-w-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggle(p.id)}
                              aria-expanded={open}
                              aria-label={`${open ? 'Hide' : 'Show'} milestones and tasks for ${p.name}`}
                              className="rounded p-0.5 text-muted hover:bg-page hover:text-ink"
                            >
                              {open ? <ChevronDown aria-hidden="true" strokeWidth={1.5} className="size-4" /> : <ChevronRight aria-hidden="true" strokeWidth={1.5} className="size-4" />}
                            </button>
                            <Link to={`/projects/${p.id}`} className="truncate text-sm font-semibold text-ink hover:text-navy hover:underline">
                              {p.name}
                            </Link>
                          </div>
                        }
                        width={width}
                        tall
                      >
                        {start && end ? (
                          <TimelineBar
                            start={start}
                            end={end}
                            left={xOf(start)}
                            ppd={ppd}
                            resizable={Boolean(p.start_date && p.target_date)}
                            height={24}
                            className={healthFill[p.health]}
                            label={`${p.name}: ${healthLabel(p.health)}, ${formatDate(p.start_date) || 'no start date'} to ${formatDate(p.target_date) || 'no target date'}`}
                            title={`${p.name} · ${healthLabel(p.health)}\n${formatDate(p.start_date) || 'No start'} – ${formatDate(p.target_date) || 'No target'}`}
                            onCommit={(s, e) => commitProject(p, s, e)}
                            onOpen={() => toggle(p.id)}
                          />
                        ) : (
                          <span className="absolute top-1/2 -translate-y-1/2 text-[12px] text-muted" style={{ left: todayX + 8 }}>
                            No dates yet.{' '}
                            <Link to={`/projects/${p.id}`} className="text-navy underline">
                              Add them
                            </Link>
                          </span>
                        )}
                        {/* Milestones on the project row too, so slips show when collapsed */}
                        {!open ? ms.map((m) => <MilestoneMark key={m.id} m={m} x={xOf(m.date)} ppd={ppd} onMove={(d) => setMovingMs({ m, date: d })} small />) : null}
                      </Row>
                      {open ? (
                        <ul aria-label={`${p.name} milestones and tasks`}>
                          {ms.map((m) => (
                            <li key={m.id}>
                              <Row
                                width={width}
                                label={
                                  <span className={cn('truncate pl-6 text-[13px]', m.done ? 'text-muted line-through' : 'text-ink')}>
                                    <span aria-hidden="true" className="mr-1.5 text-brass">◆</span>
                                    {m.name}
                                  </span>
                                }
                              >
                                {m.original_date !== m.date ? (
                                  <Ghost from={xOf(m.original_date)} to={xOf(m.date)} ppd={ppd} label={`First planned for ${formatDate(m.original_date)}`} />
                                ) : null}
                                <MilestoneMark m={m} x={xOf(m.date)} ppd={ppd} onMove={(d) => setMovingMs({ m, date: d })} />
                              </Row>
                            </li>
                          ))}
                          {ts.map((t) => {
                            const s = t.start_date ?? t.due_date!
                            const e = t.due_date ?? t.start_date!
                            return (
                              <li key={t.id}>
                                <Row
                                  width={width}
                                  label={
                                    <button type="button" onClick={() => setEditingTask(t)} className={cn('truncate pl-6 text-left text-[13px] hover:text-navy hover:underline', t.status === 'done' ? 'text-muted line-through' : 'text-ink')}>
                                      {t.title}
                                    </button>
                                  }
                                >
                                  <TimelineBar
                                    start={s}
                                    end={e}
                                    left={xOf(s)}
                                    ppd={ppd}
                                    height={14}
                                    resizable={Boolean(t.start_date && t.due_date)}
                                    className={taskFill[t.status]}
                                    label={`Task ${t.title}: ${statusLabel(t.status)}, ${t.start_date ? `${formatDate(t.start_date)} to ` : 'due '}${formatDate(t.due_date)}`}
                                    title={`${t.title} · ${statusLabel(t.status)}\n${t.start_date ? `${formatDate(t.start_date)} – ` : 'Due '}${formatDate(t.due_date)}`}
                                    onCommit={(ns, ne) => commitTask(t, ns, ne)}
                                    onOpen={() => setEditingTask(t)}
                                  />
                                </Row>
                              </li>
                            )
                          })}
                          {!ms.length && !ts.length ? (
                            <li>
                              <Row width={width} label={<span className="pl-6 text-[13px] text-muted">No dated milestones or tasks</span>}>
                                {null}
                              </Row>
                            </li>
                          ) : null}
                        </ul>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-muted" aria-label="Legend">
        <Legend className="bg-strip-green">On track</Legend>
        <Legend className="bg-strip-amber">At risk</Legend>
        <Legend className="bg-strip-red">Off track</Legend>
        <Legend className="bg-navy/80">Task</Legend>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="text-brass">◆</span> Milestone
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-2.5 rotate-45 border border-dashed border-muted" /> Original date of a slipped milestone
        </span>
      </div>

      <TaskDialog open={Boolean(editingTask)} onOpenChange={(o) => (!o ? setEditingTask(null) : undefined)} task={editingTask} />
      <MoveMilestoneDialog
        milestone={movingMs?.m ?? null}
        initialDate={movingMs?.date}
        onClose={() => setMovingMs(null)}
        onSave={async (m, date, reason) => {
          await moveMilestone.mutateAsync({ id: m.id, date, reason })
          const slip = daysSlipped(m.original_date, date)
          toast.success(`${m.name} moved to ${formatDate(date)}${slip > 0 ? ` (${slipLabel(slip)} from the original date)` : ''}.`)
        }}
      />
    </>
  )
}

function Row({ label, width, children, tall }: { label: React.ReactNode; width: number; children: React.ReactNode; tall?: boolean }) {
  return (
    <div className={cn('flex', tall ? 'h-11' : 'h-9 bg-page/40')}>
      <div style={{ width: LABEL_W }} className="sticky left-0 z-20 flex shrink-0 items-center border-r border-border bg-inherit bg-surface px-3">
        {label}
      </div>
      <div className="relative" style={{ width }}>
        {children}
      </div>
    </div>
  )
}

function MilestoneMark({ m, x, ppd, onMove, small }: { m: Milestone; x: number; ppd: number; onMove: (date: string) => void; small?: boolean }) {
  const size = small ? 10 : 13
  const w = Math.max(ppd, size + 4)
  const slipped = !m.done && daysSlipped(m.original_date, m.date) > 0
  return (
    <TimelineBar
      start={m.date}
      end={m.date}
      left={x + ppd / 2 - w / 2}
      ppd={ppd}
      resizable={false}
      height={size + 6}
      className="z-10 justify-center overflow-visible bg-transparent"
      label={`Milestone ${m.name}: ${formatDate(m.date)}${m.done ? ', done' : ''}${slipped ? `, ${slipLabel(daysSlipped(m.original_date, m.date))} from ${formatDate(m.original_date)}` : ''}. Moving it asks for a reason.`}
      title={`${m.name} · ${formatDate(m.date)}${slipped ? `\nFirst planned ${formatDate(m.original_date)} (${slipLabel(daysSlipped(m.original_date, m.date))})` : ''}`}
      onCommit={(s) => onMove(s)}
    >
      <span
        aria-hidden="true"
        className={cn(
          'block rotate-45 border',
          small
            ? 'border-navy bg-surface'
            : m.done
              ? 'border-muted bg-strip-none'
              : slipped
                ? 'border-at-risk bg-strip-amber'
                : 'border-navy bg-brass',
        )}
        style={{ width: size, height: size }}
      />
    </TimelineBar>
  )
}

/** A hollow diamond at the original date, joined to the current date by a dashed line. */
function Ghost({ from, to, ppd, label }: { from: number; to: number; ppd: number; label: string }) {
  const a = Math.min(from, to) + ppd / 2
  const b = Math.max(from, to) + ppd / 2
  return (
    <>
      <span aria-hidden="true" className="absolute top-1/2 border-t border-dashed border-muted/70" style={{ left: a, width: b - a }} />
      <span title={label} className="absolute top-1/2 size-[11px] -translate-x-1/2 -translate-y-1/2 rotate-45 border border-dashed border-muted bg-surface" style={{ left: from + ppd / 2 }}>
        <span className="sr-only">{label}</span>
      </span>
    </>
  )
}

function Legend({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={cn('inline-block h-2.5 w-5 rounded-sm', className)} />
      {children}
    </span>
  )
}
