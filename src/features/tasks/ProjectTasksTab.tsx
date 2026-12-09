import { useDeferredValue, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckSquare, Columns3, Download, List, Plus, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { cn } from '@/lib/utils'
import { useProjects } from '@/features/projects/hooks'
import { usePeople } from '@/features/people/usePeople'
import { downloadCsv } from '@/lib/csv'
import { exportFileName, tasksCsv } from '@/features/export/csvExports'
import { KanbanBoard } from '@/features/kanban/KanbanBoard'
import { isStatus, statusColumns } from '@/features/kanban/board-helpers'
import { emptyTaskFilters, filterTasks, orderAt, statusLabel, type TaskFilters } from './logic'
import { useCreateTask, useTasks, useUpdateTask } from './hooks'
import { TaskFiltersBar } from './TaskFiltersBar'
import { TaskListView, type ListGrouping } from './TaskListView'
import { TaskDialog } from './TaskDialog'
import type { Task } from './types'

export function ProjectTasksTab({ projectId }: { projectId: string }) {
  const { data: tasks, isLoading, error } = useTasks(projectId)
  const { data: projects } = useProjects()
  const { data: people } = usePeople()
  const update = useUpdateTask()
  const create = useCreateTask()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'board' ? 'board' : 'list'
  const [grouping, setGrouping] = useState<ListGrouping>('status')
  const [filters, setFilters] = useState<TaskFilters>(emptyTaskFilters)
  const [editing, setEditing] = useState<Task | null>(null)
  const [creating, setCreating] = useState(false)

  const deferredFilters = useDeferredValue(filters)
  const shown = useMemo(() => filterTasks(tasks ?? [], deferredFilters), [tasks, deferredFilters])
  // A task can be linked directly with ?task=<id> (from search or a shared link).
  const linkedId = params.get('task')
  const current = editing ?? (linkedId ? (tasks?.find((t) => t.id === linkedId) ?? null) : null)
  const closeTask = () => {
    setEditing(null)
    if (linkedId)
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          next.delete('task')
          return next
        },
        { replace: true },
      )
  }
  const setView = (v: 'list' | 'board') => setParams(v === 'board' ? { view: 'board' } : {}, { replace: true })

  return (
    <section aria-labelledby="tasks-heading" className="flex flex-col gap-4">
      <h2 id="tasks-heading" className="sr-only">
        Tasks
      </h2>
      <div className="flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label="View" className="inline-flex rounded border border-border bg-surface p-0.5">
          {(
            [
              { v: 'list', label: 'List', icon: List },
              { v: 'board', label: 'Board', icon: Columns3 },
            ] as const
          ).map(({ v, label, icon: Icon }) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-sm px-3 text-[13px] font-semibold',
                view === v ? 'bg-navy text-white' : 'text-muted hover:text-ink',
              )}
            >
              <Icon aria-hidden="true" strokeWidth={1.5} className="size-4" /> {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" asChild>
            <Link to={`/import?type=tasks&project=${projectId}`}>
              <Upload aria-hidden="true" strokeWidth={1.5} /> Import
            </Link>
          </Button>
          {tasks?.length ? (
            <Button
              variant="secondary"
              disabled={!shown.length}
              onClick={() => {
                const name = projects?.find((p) => p.id === projectId)?.name ?? 'project'
                downloadCsv(exportFileName(`${name} tasks`), tasksCsv(shown, projects, people))
                toast.success(`Exported ${shown.length} ${shown.length === 1 ? 'task' : 'tasks'}.`)
              }}
            >
              <Download aria-hidden="true" strokeWidth={1.5} /> Export CSV
            </Button>
          ) : null}
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" strokeWidth={1.5} /> Add task
          </Button>
        </div>
      </div>

      {tasks?.length ? (
        <TaskFiltersBar filters={filters} onChange={setFilters}>
          {view === 'list' ? (
            <Select
              size="sm"
              aria-label="Group tasks by"
              value={grouping}
              onChange={(e) => setGrouping(e.target.value as ListGrouping)}
              className="h-9 min-w-40"
              wrapperClassName="w-[calc(50%-5px)] sm:w-auto"
            >
              <option value="status">Group by status</option>
              <option value="assignee">Group by assignee</option>
              <option value="milestone">Group by milestone</option>
              <option value="none">No grouping</option>
            </Select>
          ) : null}
        </TaskFiltersBar>
      ) : null}

      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? (
        <Skeleton className="h-48" />
      ) : !tasks?.length && view === 'list' ? (
        <div className="flex flex-col items-start gap-3 rounded border border-border bg-surface px-5 py-6">
          <p className="text-sm text-muted">No tasks yet. Break the work into tasks so everyone can see who is doing what. Tip: press N anywhere to add one.</p>
          <Button size="sm" onClick={() => setCreating(true)}>
            <CheckSquare aria-hidden="true" strokeWidth={1.5} /> Add the first task
          </Button>
        </div>
      ) : view === 'list' ? (
        shown.length ? (
          <TaskListView tasks={shown} projectId={projectId} grouping={grouping} onOpen={setEditing} />
        ) : (
          <p className="rounded border border-border bg-surface px-5 py-6 text-sm text-muted">No tasks match these filters.</p>
        )
      ) : (
        <KanbanBoard
          columns={statusColumns(shown)}
          projects={projects}
          showProject={false}
          draggable
          fixedProjectId={projectId}
          onOpen={setEditing}
          onMove={(task, to, order) => {
            if (!isStatus(to)) return
            update.mutate({
              id: task.id,
              patch: { status: to, sort_order: order },
            })
            if (to !== task.status)
              toast.success(`Moved to ${statusLabel(to)}.`, {
                action: { label: 'Undo', onClick: () => update.mutate({ id: task.id, patch: { status: task.status, sort_order: task.sort_order } }) },
              })
          }}
          onAdd={async (column, title, pid) => {
            if (!isStatus(column)) return
            const col = (tasks ?? []).filter((t) => t.status === column).sort((a, b) => a.sort_order - b.sort_order)
            try {
              await create.mutateAsync({
                project_id: pid,
                title,
                status: column,
                sort_order: orderAt(col, col.length),
              })
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'Could not add the task.')
            }
          }}
        />
      )}

      <TaskDialog open={creating} onOpenChange={setCreating} defaults={{ project_id: projectId }} fixedProject />
      <TaskDialog open={Boolean(current)} onOpenChange={(o) => (!o ? closeTask() : undefined)} task={current} fixedProject />
    </section>
  )
}
