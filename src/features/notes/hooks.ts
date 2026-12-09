import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notesApi } from './api'
import type { Note, NotePatch } from './types'

export const noteKeys = {
  all: ['notes'] as const,
  list: (projectId: string) => ['notes', projectId] as const,
}

export function useNotes(projectId: string) {
  return useQuery({ queryKey: noteKeys.list(projectId), queryFn: () => notesApi.list(projectId) })
}

function useNoteCache(projectId: string) {
  const qc = useQueryClient()
  return (fn: (notes: Note[]) => Note[]) =>
    qc.setQueryData<Note[]>(noteKeys.list(projectId), (old) => (old ? fn(old) : old))
}

export function useCreateNote(projectId: string) {
  const qc = useQueryClient()
  const edit = useNoteCache(projectId)
  return useMutation({
    mutationFn: () => notesApi.create(projectId),
    onSuccess: (note) => {
      edit((notes) => [note, ...notes.filter((n) => n.id !== note.id)])
      void qc.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

/** Saves quietly: the list updates in place, without a refetch that could disturb typing. */
export function useSaveNote(projectId: string) {
  const edit = useNoteCache(projectId)
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: NotePatch }) => notesApi.update(id, patch),
    onSuccess: (note) => edit((notes) => notes.map((n) => (n.id === note.id ? note : n))),
  })
}

export function usePinNote(projectId: string) {
  const qc = useQueryClient()
  const edit = useNoteCache(projectId)
  return useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) => notesApi.update(id, { pinned }),
    onMutate: ({ id, pinned }) => edit((notes) => notes.map((n) => (n.id === id ? { ...n, pinned } : n))),
    onError: () => void qc.invalidateQueries({ queryKey: noteKeys.list(projectId) }),
    onSuccess: (note) => {
      edit((notes) => notes.map((n) => (n.id === note.id ? note : n)))
      void qc.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

export function useDeleteNote(projectId: string) {
  const qc = useQueryClient()
  const edit = useNoteCache(projectId)
  return useMutation({
    mutationFn: (id: string) => notesApi.remove(id),
    onSuccess: (_v, id) => {
      edit((notes) => notes.filter((n) => n.id !== id))
      void qc.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}
