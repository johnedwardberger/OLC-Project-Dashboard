import { memo, useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CalendarDays, Plus } from 'lucide-react'
import { Initials } from '@/components/Initials'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePeople, type Person } from '@/features/people/usePeople'
import type { Project } from '@/features/projects/types'
import { PriorityLabel } from '@/features/tasks/TaskBits'
import { BlockedFlagView } from '@/features/tracking/AlertFlags'
import { useBlockedLimit } from '@/features/tracking/alerts'
import { useIncrementalList } from '@/lib/useIncrementalList'
import { isTaskOverdue, orderAt } from '@/features/tasks/logic'
import type { Task } from '@/features/tasks/types'

export interface BoardColumn {
  key: string
  label: string
  dot?: string
  tasks: Task[]
}

interface Props {
  columns: BoardColumn[]
  projects: Project[] | undefined
  showProject: boolean
  /** Drag and drop moves tasks between columns; off for read-only groupings. */
  draggable: boolean
  onMove?: (task: Task, toColumn: string, sortOrder: number) => void
  onOpen: (task: Task) => void
  /** Inline "Add task" per column. Omit to hide it. */
  onAdd?: (column: string, title: string, projectId: string) => Promise<void>
  /** The project for inline adds; when missing, a project picker is shown. */
  fixedProjectId?: string
}

export function KanbanBoard({ columns, projects, showProject, draggable, onMove, onOpen, onAdd, fixedProjectId }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const columnOf = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of columns) for (const t of c.tasks) m.set(t.id, c.key)
    return m
  }, [columns])
  const taskById = useMemo(() => new Map(columns.flatMap((c) => c.tasks.map((t) => [t.id, t] as const))), [columns])
  const { data: people } = usePeople()
  const blockedLimit = useBlockedLimit()
  // Lookups built once per render of the board, not once per card.
  const view = useMemo(() => {
    const names = new Map((projects ?? []).map((p) => [p.id, p.name]))
    const persons = new Map((people ?? []).map((p) => [p.id, p]))
    return { projectName: (id: string) => names.get(id) ?? '', person: (id: string | null) => (id ? persons.get(id) : undefined), blockedLimit }
  }, [projects, people, blockedLimit])
  const projectName = view.projectName
  const labelOf = (key: string) => columns.find((c) => c.key === key)?.label ?? key
  const active = activeId ? taskById.get(activeId) : undefined

  const targetColumn = (overId: string) => columnOf.get(overId) ?? overId

  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `Picked up ${taskById.get(String(a.id))?.title ?? 'task'}.`,
    onDragOver: ({ active: a, over }) =>
      over ? `${taskById.get(String(a.id))?.title ?? 'Task'} is over ${labelOf(targetColumn(String(over.id)))}.` : undefined,
    onDragEnd: ({ active: a, over }) =>
      over ? `${taskById.get(String(a.id))?.title ?? 'Task'} moved to ${labelOf(targetColumn(String(over.id)))}.` : 'Move cancelled.',
    onDragCancel: () => 'Move cancelled.',
  }

  const handleEnd = (e: DragEndEvent) => {
    setActiveId(null)
    const { active: a, over } = e
    if (!over || !onMove) return
    const task = taskById.get(String(a.id))
    if (!task) return
    const from = columnOf.get(task.id)!
    const to = targetColumn(String(over.id))
    const column = columns.find((c) => c.key === to)
    if (!column) return

    let order: number
    if (from === to) {
      const ids = column.tasks.map((t) => t.id)
      const oldIndex = ids.indexOf(task.id)
      const newIndex = over.id === to ? ids.length - 1 : ids.indexOf(String(over.id))
      if (oldIndex === newIndex || newIndex < 0) return
      const moved = arrayMove(column.tasks, oldIndex, newIndex)
      const rest = moved.filter((t) => t.id !== task.id)
      order = orderAt(rest, newIndex)
    } else {
      const index = over.id === to ? column.tasks.length : column.tasks.findIndex((t) => t.id === over.id)
      order = orderAt(column.tasks, index < 0 ? column.tasks.length : index)
    }
    onMove(task, to, order)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragEnd={handleEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: 'To move a task, press space or enter, use the arrow keys to choose a place, then press space or enter again. Press escape to cancel.',
        },
      }}
    >
      <div className="-mx-4 relative overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
        <div className="flex min-w-max gap-4 md:min-w-0">
          {columns.map((c) => (
            <Column
              key={c.key}
              column={c}
              draggable={draggable}
              showProject={showProject}
              view={view}
              onOpen={onOpen}
              onAdd={onAdd}
              projects={projects}
              fixedProjectId={fixedProjectId}
            />
          ))}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <Card
            task={active}
            showProject={showProject}
            projectName={projectName(active.project_id)}
            assignee={view.person(active.assignee)}
            blockedLimit={blockedLimit}
            dragging
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function Column({
  column,
  draggable,
  showProject,
  view,
  onOpen,
  onAdd,
  projects,
  fixedProjectId,
}: {
  column: BoardColumn
  draggable: boolean
  showProject: boolean
  view: BoardView
  onOpen: (t: Task) => void
  onAdd?: Props['onAdd']
  projects: Project[] | undefined
  fixedProjectId?: string
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.key, disabled: !draggable })
  const headingId = `col-${column.key.replace(/\W/g, '')}`
  const { visible, hidden, showMore } = useIncrementalList(column.tasks, 40)
  const ids = useMemo(() => visible.map((t) => t.id), [visible])
  return (
    <section
      aria-labelledby={headingId}
      className={cn('flex w-[280px] shrink-0 flex-col rounded border border-border bg-page/70 md:w-auto md:min-w-0 md:flex-1', isOver && 'border-navy')}
    >
      <header className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        {column.dot ? <span aria-hidden="true" className={cn('size-2 rounded-full', column.dot)} /> : null}
        <h2 id={headingId} className="label-caps font-sans">
          {column.label}
        </h2>
        <span className="ml-auto text-[12px] text-muted" aria-label={`${column.tasks.length} tasks`}>
          {column.tasks.length}
        </span>
      </header>
      <SortableContext id={column.key} items={ids} strategy={verticalListSortingStrategy} disabled={!draggable}>
        <ol ref={setNodeRef} className="flex min-h-24 flex-1 flex-col gap-2 p-2">
          {visible.map((t) => (
            <SortableCard
              key={t.id}
              task={t}
              showProject={showProject}
              projectName={view.projectName(t.project_id)}
              assignee={view.person(t.assignee)}
              blockedLimit={view.blockedLimit}
              onOpen={onOpen}
            />
          ))}
        </ol>
      </SortableContext>
      {hidden > 0 ? (
        <Button variant="ghost" size="sm" className="mx-2 mb-1 justify-start text-navy" onClick={showMore}>
          Show {Math.min(hidden, 80)} more of {hidden}
        </Button>
      ) : null}
      {onAdd ? <InlineAdd column={column.key} onAdd={onAdd} projects={projects} fixedProjectId={fixedProjectId} /> : null}
    </section>
  )
}

interface BoardView {
  projectName: (id: string) => string
  person: (id: string | null) => Person | undefined
  blockedLimit: number
}

interface CardProps {
  task: Task
  showProject: boolean
  projectName: string
  assignee: Person | undefined
  blockedLimit: number
}

// Memoised so typing in a filter or dragging one card doesn't re-render every other card.
const SortableCard = memo(function SortableCard({ task, onOpen, ...card }: CardProps & { onOpen: (t: Task) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && 'opacity-40')}>
      <div
        {...attributes}
        {...listeners}
        aria-roledescription="Draggable task"
        onKeyDown={(e) => {
          // Enter opens the task when not dragging; space still starts a keyboard drag.
          if (e.key === 'Enter' && !isDragging) {
            e.preventDefault()
            onOpen(task)
            return
          }
          listeners?.onKeyDown?.(e)
        }}
        onClick={() => onOpen(task)}
        className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
      >
        <Card task={task} {...card} />
      </div>
    </li>
  )
})

function Card({ task, showProject, projectName, assignee, blockedLimit, dragging }: CardProps & { dragging?: boolean }) {
  const overdue = isTaskOverdue(task)
  return (
    <div
      className={cn(
        'flex cursor-pointer flex-col gap-2 rounded border border-border bg-surface p-3 text-left hover:border-navy/50',
        dragging && 'cursor-grabbing border-navy',
        task.status === 'done' && 'bg-page',
      )}
    >
      <p className={cn('text-sm font-semibold text-ink', task.status === 'done' && 'text-muted line-through')}>{task.title}</p>
      {showProject && projectName ? <p className="-mt-1 truncate text-[12px] text-muted">{projectName}</p> : null}
      <BlockedFlagView task={task} limit={blockedLimit} className="self-start" />
      <div className="flex items-center gap-2.5">
        <PriorityLabel priority={task.priority} />
        {task.due_date ? (
          <span className={cn('inline-flex items-center gap-1 text-[12px]', overdue ? 'font-semibold text-off-track' : 'text-muted')}>
            <CalendarDays aria-hidden="true" strokeWidth={1.5} className="size-3" />
            {overdue ? <span className="sr-only">Overdue, due</span> : <span className="sr-only">Due</span>}
            {formatShortDate(task.due_date)}
          </span>
        ) : null}
        <span className="ml-auto">
          <Initials person={assignee} />
        </span>
      </div>
    </div>
  )
}

function InlineAdd({
  column,
  onAdd,
  projects,
  fixedProjectId,
}: {
  column: string
  onAdd: NonNullable<Props['onAdd']>
  projects: Project[] | undefined
  fixedProjectId?: string
}) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState('')
  const [busy, setBusy] = useState(false)
  const choices = (projects ?? []).filter((p) => !p.archived)
  const chosen = fixedProjectId ?? (projectId || choices[0]?.id || '')

  if (!open) {
    return (
      <Button variant="ghost" size="sm" className="m-2 mt-0 justify-start text-muted" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" strokeWidth={1.5} /> Add task
      </Button>
    )
  }
  return (
    <form
      className="flex flex-col gap-2 p-2 pt-0"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!title.trim() || !chosen) return
        setBusy(true)
        try {
          await onAdd(column, title.trim(), chosen)
          setTitle('')
        } finally {
          setBusy(false)
        }
      }}
    >
      <Input
        autoFocus
        aria-label="New task title"
        placeholder="Task title"
        value={title}
        maxLength={300}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false)
            setTitle('')
          }
        }}
        className="h-9 text-sm"
      />
      {!fixedProjectId ? (
        <Select size="sm" aria-label="Project for the new task" value={chosen} onChange={(e) => setProjectId(e.target.value)}>
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || !title.trim() || !chosen}>
          Add
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => (setOpen(false), setTitle(''))}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
