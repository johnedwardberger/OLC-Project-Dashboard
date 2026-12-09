import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'
import { tasksApi } from './api'
import type { Task, TaskInput, TaskPatch } from './types'

export const taskKeys = {
  all: ['tasks'] as const,
  list: (projectId: string | null) => ['tasks', projectId ?? 'all'] as const,
}

/** Tasks for one project, or every task when projectId is null. */
export function useTasks(projectId: string | null) {
  return useQuery({ queryKey: taskKeys.list(projectId), queryFn: () => tasksApi.list(projectId) })
}

function useRefreshTasks() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: taskKeys.all })
    void qc.invalidateQueries({ queryKey: ['activity'] })
  }
}

type Snapshot = [QueryKey, Task[] | undefined][]

export function useCreateTask() {
  const refresh = useRefreshTasks()
  return useMutation({
    mutationFn: (input: TaskInput) => tasksApi.create(input),
    onSuccess: refresh,
  })
}

/** Optimistic: boards and lists move at once and roll back if the save fails. */
export function useUpdateTask() {
  const qc = useQueryClient()
  const refresh = useRefreshTasks()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TaskPatch }) => tasksApi.update(id, patch),
    onMutate: async ({ id, patch }): Promise<{ snapshot: Snapshot }> => {
      await qc.cancelQueries({ queryKey: taskKeys.all })
      const snapshot = qc.getQueriesData<Task[]>({ queryKey: taskKeys.all })
      qc.setQueriesData<Task[]>({ queryKey: taskKeys.all }, (old) => old?.map((t) => (t.id === id ? { ...t, ...patch } : t)))
      return { snapshot }
    },
    onError: (e, _v, ctx) => {
      ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data))
      toast.error(e instanceof Error ? e.message : 'Could not save the task.')
    },
    onSettled: refresh,
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  const refresh = useRefreshTasks()
  return useMutation({
    mutationFn: (task: Task) => tasksApi.remove(task.id),
    onMutate: async (task) => {
      await qc.cancelQueries({ queryKey: taskKeys.all })
      const snapshot = qc.getQueriesData<Task[]>({ queryKey: taskKeys.all })
      qc.setQueriesData<Task[]>({ queryKey: taskKeys.all }, (old) => old?.filter((t) => t.id !== task.id))
      return { snapshot }
    },
    onError: (e, _v, ctx) => {
      ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data))
      toast.error(e instanceof Error ? e.message : 'Could not delete the task.')
    },
    onSettled: refresh,
  })
}

/** Delete with an Undo toast that puts the task back as it was. */
export function useDeleteTaskWithUndo() {
  const remove = useDeleteTask()
  const create = useCreateTask()
  return (task: Task) =>
    remove.mutate(task, {
      onSuccess: () =>
        toast.success(`Deleted "${task.title}".`, {
          action: {
            label: 'Undo',
            onClick: () =>
              create.mutate(
                {
                  project_id: task.project_id,
                  title: task.title,
                  description: task.description,
                  assignee: task.assignee,
                  start_date: task.start_date,
                  due_date: task.due_date,
                  status: task.status,
                  priority: task.priority,
                  sort_order: task.sort_order,
                  milestone_id: task.milestone_id,
                },
                { onError: (e) => toast.error(e.message) },
              ),
          },
        }),
    })
}
