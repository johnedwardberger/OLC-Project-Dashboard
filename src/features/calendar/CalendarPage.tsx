import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { addDays, addMonths, addWeeks, differenceInCalendarDays, format, isSameMonth, isToday, parseISO } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { formatDate } from '@/lib/format'
import { daysSlipped, slipLabel } from '@/lib/milestones'
import { cn } from '@/lib/utils'
import { useAllMilestones, useMoveMilestone, useProjects } from '@/features/projects/hooks'
import { MoveMilestoneDialog } from '@/features/projects/MoveMilestoneDialog'
import type { Milestone } from '@/features/projects/types'
import { useTasks, useUpdateTask } from '@/features/tasks/hooks'
import { TaskDialog } from '@/features/tasks/TaskDialog'
import type { Task } from '@/features/tasks/types'
import { shiftISODate, toISODate } from '@/features/timeline/scale'
import { AddOnDayDialog } from './AddOnDayDialog'
import { calendarItems, itemsByDay, monthGrid, projectColors, weekDays, type CalItem } from './logic'

type View = 'month' | 'week' | 'agenda'
const MAX_IN_CELL = 3

export default function CalendarPage() {
  const { data: projects, isLoading: lp, error } = useProjects()
  const { data: tasks, isLoading: lt } = useTasks(null)
  const { data: milestones, isLoading: lm } = useAllMilestones()
  const updateTask = useUpdateTask()
  const moveMilestone = useMoveMilestone()
  const navigate = useNavigate()
  // Phones start on the agenda, which fits a narrow screen.
  const [view, setView] = useState<View>(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 'agenda' : 'month'))
  const [cursor, setCursor] = useState(() => new Date())
  const [projectFilter, setProjectFilter] = useState('')
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [newTaskDate, setNewTaskDate] = useState<string | null>(null)
  const [addingOn, setAddingOn] = useState<string | null>(null)
  const [movingMs, setMovingMs] = useState<{ m: Milestone; date: string } | null>(null)
  const [dragging, setDragging] = useState<CalItem | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor))

  const live = useMemo(() => (projects ?? []).filter((p) => !p.archived), [projects])
  const colors = useMemo(() => projectColors(live), [live])
  const items = useMemo(() => calendarItems(tasks ?? [], milestones ?? [], projects ?? [], projectFilter), [tasks, milestones, projects, projectFilter])
  const byDay = useMemo(() => itemsByDay(items), [items])
  const projectName = (id: string) => live.find((p) => p.id === id)?.name ?? ''

  const open = (i: CalItem) => {
    if (i.task) setEditingTask(i.task)
    else void navigate(`/projects/${i.projectId}`)
  }

  const reschedule = (i: CalItem, date: string) => {
    if (i.date === date) return
    if (i.milestone) {
      setMovingMs({ m: i.milestone, date })
      return
    }
    const t = i.task!
    const delta = differenceInCalendarDays(parseISO(date), parseISO(i.date))
    const before = { due_date: t.due_date, start_date: t.start_date }
    const patch = { due_date: date, ...(t.start_date ? { start_date: shiftISODate(t.start_date, delta) } : {}) }
    updateTask.mutate(
      { id: t.id, patch },
      {
        onSuccess: () =>
          toast.success(`"${t.title}" is now due ${formatDate(date)}.`, {
            action: { label: 'Undo', onClick: () => updateTask.mutate({ id: t.id, patch: before }) },
          }),
      },
    )
  }

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null)
    const item = e.active.data.current?.item as CalItem | undefined
    const date = e.over?.id ? String(e.over.id) : null
    if (item && date) reschedule(item, date)
  }

  const step = (dir: 1 | -1) => setCursor((c) => (view === 'month' ? addMonths(c, dir) : view === 'week' ? addWeeks(c, dir) : addDays(c, 30 * dir)))
  const title =
    view === 'month'
      ? format(cursor, 'MMMM yyyy')
      : view === 'week'
        ? `${format(weekDays(cursor)[0]!, 'MMM d')} – ${format(weekDays(cursor)[6]!, 'MMM d, yyyy')}`
        : `${format(cursor, 'MMM d')} – ${format(addDays(cursor, 29), 'MMM d, yyyy')}`

  const loading = lp || lt || lm

  return (
    <>
      <PageHeader title="Calendar" subtitle="Task due dates and milestones. Drag an item to another day to reschedule it." />
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {loading ? (
        <Skeleton className="h-[560px]" />
      ) : !live.length ? (
        <EmptyState
          icon={CalendarDays}
          title="Nothing scheduled yet"
          description="Tasks with due dates and project milestones appear here once you create a project."
          action={
            <Button asChild>
              <Link to="/projects">Go to Projects</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1">
              <Button
                variant="secondary"
                size="icon"
                className="size-9"
                aria-label={`Previous ${view === 'agenda' ? '30 days' : view}`}
                onClick={() => step(-1)}
              >
                <ChevronLeft aria-hidden="true" strokeWidth={1.5} />
              </Button>
              <Button variant="secondary" size="icon" className="size-9" aria-label={`Next ${view === 'agenda' ? '30 days' : view}`} onClick={() => step(1)}>
                <ChevronRight aria-hidden="true" strokeWidth={1.5} />
              </Button>
              <Button variant="secondary" size="sm" className="h-9" onClick={() => setCursor(new Date())}>
                Today
              </Button>
            </div>
            <h2 className="font-serif text-xl text-ink" aria-live="polite">
              {title}
            </h2>
            <div className="ml-auto flex flex-wrap items-center gap-2.5">
              <Select
                size="sm"
                aria-label="Filter by project"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className={cn('h-9 min-w-40', projectFilter && 'border-navy font-semibold')}
              >
                <option value="">All projects</option>
                {live.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <div role="group" aria-label="View" className="inline-flex rounded border border-border bg-surface p-0.5">
                {(['month', 'week', 'agenda'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cn('h-8 rounded-sm px-3 text-[13px] font-semibold capitalize', view === v ? 'bg-navy text-white' : 'text-muted hover:text-ink')}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <DndContext
            sensors={sensors}
            onDragStart={(e) => setDragging((e.active.data.current?.item as CalItem) ?? null)}
            onDragCancel={() => setDragging(null)}
            onDragEnd={onDragEnd}
            accessibility={{
              announcements: {
                onDragStart: ({ active }) => `Picked up ${(active.data.current?.item as CalItem | undefined)?.title ?? 'item'}.`,
                onDragOver: ({ over }) => (over ? `Over ${formatDate(String(over.id))}.` : undefined),
                onDragEnd: ({ over }) => (over ? `Dropped on ${formatDate(String(over.id))}.` : 'Move cancelled.'),
                onDragCancel: () => 'Move cancelled.',
              },
            }}
          >
            {view === 'month' ? (
              <MonthView
                cursor={cursor}
                byDay={byDay}
                colors={colors}
                projectName={projectName}
                onOpen={open}
                onAdd={setAddingOn}
                onMore={(d) => (setCursor(d), setView('week'))}
              />
            ) : view === 'week' ? (
              <WeekView cursor={cursor} byDay={byDay} colors={colors} projectName={projectName} onOpen={open} onAdd={setAddingOn} />
            ) : (
              <AgendaView cursor={cursor} items={items} colors={colors} projectName={projectName} onOpen={open} />
            )}
            <DragOverlay dropAnimation={null}>{dragging ? <ChipBody item={dragging} color={colors.get(dragging.projectId)} /> : null}</DragOverlay>
          </DndContext>

          <ul aria-label="Project colors" className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-muted">
            {live.map((p) => (
              <li key={p.id} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-2.5 w-1 rounded-sm" style={{ background: colors.get(p.id) }} />
                {p.name}
              </li>
            ))}
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="text-brass">
                ◆
              </span>{' '}
              Milestone
            </li>
          </ul>
        </div>
      )}

      <AddOnDayDialog
        date={addingOn}
        projects={live}
        defaultProjectId={projectFilter}
        onClose={() => setAddingOn(null)}
        onAddTask={(d) => {
          setAddingOn(null)
          setNewTaskDate(d)
        }}
      />
      <TaskDialog
        open={Boolean(newTaskDate)}
        onOpenChange={(o) => (!o ? setNewTaskDate(null) : undefined)}
        defaults={{ due_date: newTaskDate ?? undefined, project_id: projectFilter || undefined }}
      />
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

interface ViewProps {
  byDay: Map<string, CalItem[]>
  colors: Map<string, string>
  projectName: (id: string) => string
  onOpen: (i: CalItem) => void
}

function MonthView({
  cursor,
  byDay,
  colors,
  projectName,
  onOpen,
  onAdd,
  onMore,
}: ViewProps & { cursor: Date; onAdd: (d: string) => void; onMore: (d: Date) => void }) {
  const weeks = monthGrid(cursor)
  return (
    <div className="relative overflow-x-auto rounded border border-border bg-surface">
      <div role="grid" aria-label={format(cursor, 'MMMM yyyy')} className="min-w-[720px]">
        <div role="row" className="grid grid-cols-7 border-b border-border">
          {weeks[0]!.map((d) => (
            <div role="columnheader" key={d.toISOString()} className="label-caps px-2 py-2">
              {format(d, 'EEE')}
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div role="row" key={week[0]!.toISOString()} className="grid grid-cols-7 border-b border-border last:border-0">
            {week.map((d) => {
              const iso = toISODate(d)
              const list = byDay.get(iso) ?? []
              return (
                <DayCell key={iso} date={d} muted={!isSameMonth(d, cursor)} onAdd={onAdd} className="min-h-[112px]">
                  {list.slice(0, MAX_IN_CELL).map((i) => (
                    <Chip key={i.kind + i.id} item={i} color={colors.get(i.projectId)} projectName={projectName(i.projectId)} onOpen={onOpen} />
                  ))}
                  {list.length > MAX_IN_CELL ? (
                    <button type="button" onClick={() => onMore(d)} className="px-1 text-left text-[12px] font-semibold text-navy hover:underline">
                      {list.length - MAX_IN_CELL} more
                    </button>
                  ) : null}
                </DayCell>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

function WeekView({ cursor, byDay, colors, projectName, onOpen, onAdd }: ViewProps & { cursor: Date; onAdd: (d: string) => void }) {
  const days = weekDays(cursor)
  return (
    <div className="relative overflow-x-auto rounded border border-border bg-surface">
      <div role="grid" aria-label="Week" className="grid min-w-[720px] grid-cols-7">
        {days.map((d) => (
          <DayCell key={d.toISOString()} date={d} onAdd={onAdd} showWeekday className="min-h-[420px] border-r border-border last:border-r-0">
            {(byDay.get(toISODate(d)) ?? []).map((i) => (
              <Chip key={i.kind + i.id} item={i} color={colors.get(i.projectId)} projectName={projectName(i.projectId)} onOpen={onOpen} showProject />
            ))}
          </DayCell>
        ))}
      </div>
    </div>
  )
}

function AgendaView({ cursor, items, colors, projectName, onOpen }: Omit<ViewProps, 'byDay'> & { cursor: Date; items: CalItem[] }) {
  const from = toISODate(cursor)
  const to = toISODate(addDays(cursor, 29))
  const viewingToday = isToday(cursor)
  const overdue = viewingToday ? items.filter((i) => i.overdue) : []
  const upcoming = items.filter((i) => i.date >= from && i.date <= to)
  const groups = [...itemsByDay(upcoming).entries()]
  return (
    <div className="flex flex-col gap-4">
      {overdue.length ? <AgendaGroup label="Overdue" items={overdue} colors={colors} projectName={projectName} onOpen={onOpen} danger /> : null}
      {groups.length ? (
        groups.map(([date, list]) => (
          <AgendaGroup key={date} label={format(parseISO(date), 'EEEE, MMM d')} items={list} colors={colors} projectName={projectName} onOpen={onOpen} />
        ))
      ) : (
        <p className="rounded border border-border bg-surface px-5 py-6 text-sm text-muted">Nothing due in these 30 days.</p>
      )}
    </div>
  )
}

function AgendaGroup({
  label,
  items,
  colors,
  projectName,
  onOpen,
  danger,
}: {
  label: string
  items: CalItem[]
  colors: Map<string, string>
  projectName: (id: string) => string
  onOpen: (i: CalItem) => void
  danger?: boolean
}) {
  return (
    <section aria-label={label}>
      <h3 className={cn('label-caps mb-1.5 font-sans', danger && 'text-off-track')}>{label}</h3>
      <ul className="flex flex-col divide-y divide-border rounded border border-border bg-surface">
        {items.map((i) => (
          <li key={i.kind + i.id}>
            <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-page">
              <span aria-hidden="true" className="h-8 w-1 shrink-0 rounded-sm" style={{ background: colors.get(i.projectId) }} />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm font-semibold', i.done ? 'text-muted line-through' : 'text-ink')}>
                  {i.kind === 'milestone' ? (
                    <>
                      <span aria-hidden="true" className="mr-1 text-brass">
                        ◆
                      </span>
                      <span className="sr-only">Milestone: </span>
                    </>
                  ) : (
                    <span className="sr-only">Task: </span>
                  )}
                  {i.title}
                </span>
                <span className="block truncate text-[13px] text-muted">{projectName(i.projectId)}</span>
              </span>
              <span className={cn('text-[13px] whitespace-nowrap', i.overdue ? 'font-semibold text-off-track' : 'text-muted')}>
                {danger ? formatDate(i.date) : i.done ? 'Done' : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DayCell({
  date,
  muted,
  onAdd,
  children,
  className,
  showWeekday,
}: {
  date: Date
  muted?: boolean
  onAdd: (d: string) => void
  children: React.ReactNode
  className?: string
  showWeekday?: boolean
}) {
  const iso = toISODate(date)
  const { setNodeRef, isOver } = useDroppable({ id: iso })
  const today = isToday(date)
  return (
    <div
      ref={setNodeRef}
      role="gridcell"
      onClick={(e) => {
        if (e.target === e.currentTarget) onAdd(iso)
      }}
      className={cn(
        'group flex cursor-pointer flex-col gap-1 border-r border-border p-1.5 last:border-r-0',
        muted && 'bg-page/60',
        isOver && 'bg-navy/5 outline-2 -outline-offset-2 outline-navy',
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <span
          className={cn(
            'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] font-semibold',
            today ? 'bg-navy text-white' : muted ? 'text-muted' : 'text-ink',
          )}
        >
          {showWeekday ? `${format(date, 'EEE')} ` : ''}
          <span className="sr-only">{format(date, 'MMM')} </span>
          {format(date, 'd')}
          <span className="sr-only">, {format(date, 'yyyy')}</span>
        </span>
        <button
          type="button"
          onClick={() => onAdd(iso)}
          aria-label={`Add to ${formatDate(date)}`}
          className="rounded p-0.5 text-muted opacity-0 group-hover:opacity-100 hover:bg-page hover:text-ink focus-visible:opacity-100"
        >
          <Plus aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
        </button>
      </div>
      {children}
    </div>
  )
}

function Chip({
  item,
  color,
  projectName,
  onOpen,
  showProject,
}: {
  item: CalItem
  color?: string
  projectName: string
  onOpen: (i: CalItem) => void
  showProject?: boolean
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.kind + item.id, data: { item } })
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      aria-roledescription="Draggable item"
      onClick={() => onOpen(item)}
      title={`${item.kind === 'milestone' ? 'Milestone' : 'Task'}: ${item.title} · ${projectName}${item.overdue ? ' · overdue' : ''}`}
      className={cn('w-full touch-none text-left', isDragging && 'opacity-30')}
    >
      <ChipBody item={item} color={color} projectName={showProject ? projectName : undefined} />
    </button>
  )
}

function ChipBody({ item, color, projectName }: { item: CalItem; color?: string; projectName?: string }) {
  return (
    <span className="flex items-stretch gap-1.5 rounded-sm border border-border bg-surface py-0.5 pr-1.5 hover:border-navy/50">
      <span aria-hidden="true" className="w-1 shrink-0 rounded-l-sm" style={{ background: color }} />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[12px] font-semibold', item.done ? 'text-muted line-through' : item.overdue ? 'text-off-track' : 'text-ink')}>
          {item.kind === 'milestone' ? (
            <>
              <span aria-hidden="true" className="mr-0.5 text-brass">
                ◆
              </span>
              <span className="sr-only">Milestone: </span>
            </>
          ) : (
            <span className="sr-only">Task: </span>
          )}
          {item.title}
          {item.overdue ? <span className="sr-only"> (overdue)</span> : null}
        </span>
        {projectName ? <span className="block truncate text-[11px] text-muted">{projectName}</span> : null}
      </span>
    </span>
  )
}
