import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Columns3, Download, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { phaseOptions, useAppSettings } from '@/features/settings/useAppSettings'
import { useProjects } from '@/features/projects/hooks'
import { usePeople } from '@/features/people/usePeople'
import { downloadCsv } from '@/lib/csv'
import { exportFileName, tasksCsv } from '@/features/export/csvExports'
import { useCreateTask, useTasks, useUpdateTask } from '@/features/tasks/hooks'
import { emptyTaskFilters, filterTasks, orderAt, statusLabel, type TaskFilters } from '@/features/tasks/logic'
import { TaskFiltersBar } from '@/features/tasks/TaskFiltersBar'
import { TaskDialog } from '@/features/tasks/TaskDialog'
import type { Task } from '@/features/tasks/types'
import { KanbanBoard } from './KanbanBoard'
import { isStatus, phaseColumns, statusColumns } from './board-helpers'

export default function KanbanPage() {
  const { data: tasks, isLoading, error } = useTasks(null)
  const { data: projects, isLoading: loadingProjects } = useProjects()
  const { data: settings } = useAppSettings()
  const { data: people } = usePeople()
  const update = useUpdateTask()
  const create = useCreateTask()
  const [filters, setFilters] = useState<TaskFilters>(emptyTaskFilters)
  // The search box updates at once; the board catches up without blocking typing.
  const deferredFilters = useDeferredValue(filters)
  const [groupByPhase, setGroupByPhase] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const [creating, setCreating] = useState(false)

  const liveProjects = useMemo(() => (projects ?? []).filter((p) => !p.archived), [projects])
  const shown = useMemo(() => {
    const live = new Set(liveProjects.map((p) => p.id))
    return filterTasks(
      (tasks ?? []).filter((t) => live.has(t.project_id)),
      deferredFilters,
    )
  }, [tasks, liveProjects, deferredFilters])
  const phases = phaseOptions(settings, ...liveProjects.map((p) => p.phase))
  const columns = groupByPhase ? phaseColumns(shown, liveProjects, phases) : statusColumns(shown)

  return (
    <>
      <PageHeader
        title="Kanban"
        subtitle={
          groupByPhase ? 'Tasks grouped by their project’s phase. Switch to status to drag cards.' : 'Drag cards between columns to change their status.'
        }
        actions={
          liveProjects.length ? (
            <>
              <Button
                variant="secondary"
                disabled={!shown.length}
                onClick={() => {
                  downloadCsv(exportFileName('tasks'), tasksCsv(shown, liveProjects, people))
                  toast.success(`Exported ${shown.length} ${shown.length === 1 ? 'task' : 'tasks'}.`)
                }}
              >
                <Download aria-hidden="true" strokeWidth={1.5} /> Export CSV
              </Button>
              <Button onClick={() => setCreating(true)}>
                <Plus aria-hidden="true" strokeWidth={1.5} /> New task
              </Button>
            </>
          ) : null
        }
      />
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading || loadingProjects ? (
        <div className="flex gap-4" aria-busy="true" aria-label="Loading tasks">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-72 flex-1" />
          ))}
        </div>
      ) : !liveProjects.length ? (
        <EmptyState
          icon={Columns3}
          title="No projects yet"
          description="Tasks belong to projects. Create a project first, then add its tasks here."
          action={
            <Button asChild>
              <Link to="/projects">Go to Projects</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <TaskFiltersBar filters={filters} onChange={setFilters} projects={liveProjects}>
            <Select
              size="sm"
              aria-label="Columns"
              value={groupByPhase ? 'phase' : 'status'}
              onChange={(e) => setGroupByPhase(e.target.value === 'phase')}
              className="h-9 min-w-0 sm:min-w-44"
              wrapperClassName="w-[calc(50%-5px)] sm:w-auto"
            >
              <option value="status">Columns: task status</option>
              <option value="phase">Columns: project phase</option>
            </Select>
          </TaskFiltersBar>
          <KanbanBoard
            columns={columns}
            projects={projects}
            showProject={!filters.project}
            draggable={!groupByPhase}
            fixedProjectId={filters.project || undefined}
            onOpen={setEditing}
            onMove={(task, to, order) => {
              if (!isStatus(to)) return
              update.mutate({ id: task.id, patch: { status: to, sort_order: order } })
              if (to !== task.status)
                toast.success(`Moved to ${statusLabel(to)}.`, {
                  action: { label: 'Undo', onClick: () => update.mutate({ id: task.id, patch: { status: task.status, sort_order: task.sort_order } }) },
                })
            }}
            onAdd={
              groupByPhase
                ? undefined
                : async (column, title, projectId) => {
                    if (!isStatus(column)) return
                    const col = (tasks ?? []).filter((t) => t.status === column).sort((a, b) => a.sort_order - b.sort_order)
                    try {
                      await create.mutateAsync({ project_id: projectId, title, status: column, sort_order: orderAt(col, col.length) })
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : 'Could not add the task.')
                    }
                  }
            }
          />
        </div>
      )}
      <TaskDialog open={creating} onOpenChange={setCreating} defaults={{ project_id: filters.project || undefined }} />
      <TaskDialog open={Boolean(editing)} onOpenChange={(o) => (!o ? setEditing(null) : undefined)} task={editing} />
    </>
  )
}
