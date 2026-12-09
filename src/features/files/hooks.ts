import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { filesApi, UploadCancelled } from './api'
import type { ProjectFile } from './types'

export const fileKeys = {
  all: ['files'] as const,
  list: (projectId: string) => ['files', projectId] as const,
}

export function useFiles(projectId: string) {
  return useQuery({ queryKey: fileKeys.list(projectId), queryFn: () => filesApi.list(projectId) })
}

function useFileCache(projectId: string) {
  const qc = useQueryClient()
  return (fn: (files: ProjectFile[]) => ProjectFile[]) =>
    qc.setQueryData<ProjectFile[]>(fileKeys.list(projectId), (old) => fn(old ?? []))
}

export function useRenameFile(projectId: string) {
  const qc = useQueryClient()
  const edit = useFileCache(projectId)
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => filesApi.rename(id, name),
    onSuccess: (file) => {
      edit((files) => files.map((f) => (f.id === file.id ? file : f)))
      void qc.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

export function useDeleteFile(projectId: string) {
  const qc = useQueryClient()
  const edit = useFileCache(projectId)
  return useMutation({
    mutationFn: (file: ProjectFile) => filesApi.remove(file),
    onSuccess: (_v, file) => {
      edit((files) => files.filter((f) => f.id !== file.id))
      void qc.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

export interface Upload {
  key: string
  name: string
  size: number
  progress: number
  state: 'waiting' | 'uploading' | 'error'
  error?: string
}

const PARALLEL = 3

/** Uploads files a few at a time, with progress and cancel. Finished uploads join the file list. */
export function useUploads(projectId: string) {
  const qc = useQueryClient()
  const edit = useFileCache(projectId)
  const [uploads, setUploads] = useState<Upload[]>([])
  const queue = useRef<{ key: string; file: File }[]>([])
  const running = useRef(new Map<string, AbortController>())

  const patch = useCallback((key: string, p: Partial<Upload>) => {
    setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...p } : u)))
  }, [])

  const pumpRef = useRef<() => void>(() => {})
  const pump = useCallback(() => {
    while (running.current.size < PARALLEL && queue.current.length) {
      const next = queue.current.shift()
      if (!next) break
      const { key, file } = next
      const controller = new AbortController()
      running.current.set(key, controller)
      patch(key, { state: 'uploading' })
      filesApi
        .upload(projectId, file, (progress) => patch(key, { progress }), controller.signal)
        .then((row) => {
          edit((files) => [row, ...files.filter((f) => f.id !== row.id)])
          setUploads((list) => list.filter((u) => u.key !== key))
          void qc.invalidateQueries({ queryKey: ['activity'] })
        })
        .catch((e: unknown) => {
          if (e instanceof UploadCancelled) setUploads((list) => list.filter((u) => u.key !== key))
          else patch(key, { state: 'error', error: e instanceof Error ? e.message : 'Upload failed.' })
        })
        .finally(() => {
          running.current.delete(key)
          pumpRef.current()
        })
    }
  }, [edit, patch, projectId, qc])
  useEffect(() => {
    pumpRef.current = pump
  }, [pump])

  const add = useCallback(
    (files: File[]) => {
      const items = files.map((file) => ({ key: crypto.randomUUID(), file }))
      queue.current.push(...items)
      setUploads((list) => [
        ...list,
        ...items.map(({ key, file }) => ({ key, name: file.name, size: file.size, progress: 0, state: 'waiting' as const })),
      ])
      pump()
    },
    [pump],
  )

  const cancel = useCallback((key: string) => {
    const controller = running.current.get(key)
    if (controller) controller.abort()
    else {
      queue.current = queue.current.filter((q) => q.key !== key)
      setUploads((list) => list.filter((u) => u.key !== key))
    }
  }, [])

  const dismiss = useCallback((key: string) => setUploads((list) => list.filter((u) => u.key !== key)), [])

  return { uploads, add, cancel, dismiss, busy: uploads.some((u) => u.state !== 'error') }
}
