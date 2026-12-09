import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Health } from '@/lib/health'
import { filesApi } from '@/features/files/api'
import { projectsApi } from './api'
import type { Project, ProjectInput, ProjectPatch } from './types'

export const projectKeys = {
  all: ['projects'] as const,
  list: ['projects', 'list'] as const,
  detail: (id: string) => ['projects', 'detail', id] as const,
  updates: (id: string) => ['projects', 'updates', id] as const,
  milestones: (id: string) => ['projects', 'milestones', id] as const,
  milestoneChanges: (id: string) => ['projects', 'milestone-changes', id] as const,
  allMilestones: ['projects', 'all-milestones'] as const,
  allUpdates: ['projects', 'all-updates'] as const,
  activity: (id: string | null) => ['activity', id ?? 'all'] as const,
}

export function useProjects() {
  return useQuery({ queryKey: projectKeys.list, queryFn: projectsApi.list })
}

export function useProject(id: string) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: projectKeys.detail(id),
    queryFn: () => projectsApi.get(id),
    // Show the row from the list straight away while the page loads.
    initialData: () => qc.getQueryData<Project[]>(projectKeys.list)?.find((p) => p.id === id),
    initialDataUpdatedAt: () => qc.getQueryState(projectKeys.list)?.dataUpdatedAt,
  })
}

export function useStatusUpdates(projectId: string) {
  return useQuery({ queryKey: projectKeys.updates(projectId), queryFn: () => projectsApi.statusUpdates(projectId) })
}

export function useMilestones(projectId: string) {
  return useQuery({
    queryKey: projectKeys.milestones(projectId),
    queryFn: () => projectsApi.milestones(projectId),
    enabled: Boolean(projectId),
  })
}

export function useMilestoneChanges(projectId: string, milestoneIds: string[] | undefined) {
  return useQuery({
    queryKey: [...projectKeys.milestoneChanges(projectId), milestoneIds?.join(',')],
    queryFn: () => projectsApi.milestoneChanges(milestoneIds ?? []),
    enabled: Boolean(milestoneIds),
  })
}

export function useAllMilestones() {
  return useQuery({ queryKey: projectKeys.allMilestones, queryFn: projectsApi.allMilestones })
}

export function useAllStatusUpdates() {
  return useQuery({ queryKey: projectKeys.allUpdates, queryFn: projectsApi.allStatusUpdates })
}

export function useActivity(projectId: string | null) {
  return useQuery({ queryKey: projectKeys.activity(projectId), queryFn: () => projectsApi.activity(projectId) })
}

/** Refresh everything that a project change can affect. */
function useRefreshProject() {
  const qc = useQueryClient()
  return (projectId?: string) => {
    void qc.invalidateQueries({ queryKey: projectKeys.all })
    void qc.invalidateQueries({ queryKey: ['activity'] })
    if (projectId) void qc.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
  }
}

export function useCreateProject() {
  const refresh = useRefreshProject()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: ProjectInput) => projectsApi.create(input),
    onSuccess: (p) => {
      qc.setQueryData(projectKeys.detail(p.id), p)
      refresh()
    },
  })
}

/** Optimistic: the list and the project page change at once, and roll back on error. */
export function useUpdateProject() {
  const qc = useQueryClient()
  const refresh = useRefreshProject()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ProjectPatch }) => projectsApi.update(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: projectKeys.list })
      await qc.cancelQueries({ queryKey: projectKeys.detail(id) })
      const prevList = qc.getQueryData<Project[]>(projectKeys.list)
      const prevDetail = qc.getQueryData<Project | null>(projectKeys.detail(id))
      qc.setQueryData<Project[]>(projectKeys.list, (old) => old?.map((p) => (p.id === id ? { ...p, ...patch } : p)))
      qc.setQueryData<Project | null>(projectKeys.detail(id), (old) => (old ? { ...old, ...patch } : old))
      return { prevList, prevDetail }
    },
    onError: (e, { id }, ctx) => {
      qc.setQueryData(projectKeys.list, ctx?.prevList)
      qc.setQueryData(projectKeys.detail(id), ctx?.prevDetail)
      toast.error(e instanceof Error ? e.message : 'Could not save the change.')
    },
    onSettled: (_d, _e, { id }) => refresh(id),
  })
}

export function useDeleteProject() {
  const qc = useQueryClient()
  const refresh = useRefreshProject()
  return useMutation({
    // The project's file rows go with it, so note the stored objects first and clear them after.
    mutationFn: async (id: string) => {
      const paths = await filesApi.storedPaths(id)
      await projectsApi.remove(id)
      await filesApi.removeObjects(paths)
    },
    onSuccess: (_d, id) => {
      qc.setQueryData<Project[]>(projectKeys.list, (old) => old?.filter((p) => p.id !== id))
      qc.removeQueries({ queryKey: projectKeys.detail(id) })
      refresh()
    },
  })
}

export function usePostStatusUpdate(projectId: string) {
  const refresh = useRefreshProject()
  return useMutation({
    mutationFn: ({ body, health }: { body: string; health: Health }) => projectsApi.postStatusUpdate(projectId, body, health),
    onSuccess: () => refresh(projectId),
  })
}

export function useDeleteStatusUpdate(projectId: string) {
  const refresh = useRefreshProject()
  return useMutation({
    mutationFn: (id: string) => projectsApi.deleteStatusUpdate(id),
    onSuccess: () => refresh(projectId),
  })
}

export function useMilestoneActions(projectId: string) {
  const refresh = useRefreshProject()
  const done = { onSettled: () => refresh(projectId) }
  return {
    add: useMutation({ mutationFn: ({ name, date }: { name: string; date: string }) => projectsApi.addMilestone(projectId, name, date), ...done }),
    rename: useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => projectsApi.updateMilestone(id, { name }), ...done }),
    setDone: useMutation({ mutationFn: ({ id, value }: { id: string; value: boolean }) => projectsApi.updateMilestone(id, { done: value }), ...done }),
    move: useMutation({
      mutationFn: ({ id, date, reason }: { id: string; date: string; reason: string }) => projectsApi.moveMilestone(id, date, reason),
      ...done,
    }),
    remove: useMutation({ mutationFn: (id: string) => projectsApi.deleteMilestone(id), ...done }),
  }
}

/** Move any milestone (Timeline, Calendar) and record the reason. */
export function useMoveMilestone() {
  const refresh = useRefreshProject()
  return useMutation({
    mutationFn: ({ id, date, reason }: { id: string; date: string; reason: string }) => projectsApi.moveMilestone(id, date, reason),
    onSettled: () => refresh(),
  })
}
