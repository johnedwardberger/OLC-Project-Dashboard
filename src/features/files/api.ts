import { supabase } from '@/lib/supabase'
import { env } from '@/lib/env'
import { friendlyDbError } from '@/features/projects/api'
import { mimeFor, storagePathFor } from './logic'
import type { ProjectFile } from './types'

export const BUCKET = 'project-files'

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw friendlyDbError(res.error)
  return res.data as T
}

export class UploadCancelled extends Error {
  constructor() {
    super('Upload cancelled.')
  }
}

/**
 * Sends the file straight to Supabase Storage with XMLHttpRequest, which (unlike
 * fetch) reports upload progress. It uses the signed-in user's own token, so
 * the bucket's security rules apply.
 */
function putObject(path: string, file: File, mime: string, onProgress: (fraction: number) => void, signal: AbortSignal, token: string) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const url = `${env.supabaseUrl}/storage/v1/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`
    xhr.open('POST', url)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('apikey', env.supabaseAnonKey)
    xhr.setRequestHeader('Content-Type', mime)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.setRequestHeader('cache-control', 'max-age=3600')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      let message = `Upload failed (${xhr.status}).`
      try {
        const body = JSON.parse(xhr.responseText) as { message?: string; error?: string }
        message = body.message || body.error || message
      } catch {
        // keep the generic message
      }
      if (xhr.status === 413 || /exceeded the maximum allowed size/i.test(message)) message = 'The file is larger than the upload limit.'
      else if (/mime type/i.test(message)) message = 'That file type is not allowed.'
      else if (xhr.status === 403 || /row-level security/i.test(message)) message = 'You do not have permission to upload here.'
      reject(new Error(message))
    }
    xhr.onerror = () => reject(new Error('Could not reach the server. Check your connection and try again.'))
    xhr.onabort = () => reject(new UploadCancelled())
    signal.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(file)
  })
}

export const filesApi = {
  async list(projectId: string): Promise<ProjectFile[]> {
    return check(await supabase.from('files').select('*').eq('project_id', projectId).order('created_at', { ascending: false }))
  },

  async upload(projectId: string, file: File, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<ProjectFile> {
    const mime = mimeFor(file.name) ?? 'application/octet-stream'
    const path = storagePathFor(projectId, file.name, crypto.randomUUID())
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) throw new Error('Your session has ended. Sign in again to upload.')
    await putObject(path, file, mime, onProgress, signal, token)
    const res = await supabase
      .from('files')
      .insert({ project_id: projectId, storage_path: path, name: file.name.slice(0, 255), size: file.size, mime })
      .select()
      .single()
    if (res.error) {
      // Don't leave an object behind that no row points to.
      await supabase.storage.from(BUCKET).remove([path])
      throw friendlyDbError(res.error)
    }
    return res.data as ProjectFile
  },

  async rename(id: string, name: string): Promise<ProjectFile> {
    return check(await supabase.from('files').update({ name }).eq('id', id).select().single())
  },

  /** Removes the row first, so a file never shows in the list without its content. */
  async remove(file: ProjectFile): Promise<void> {
    check(await supabase.from('files').delete().eq('id', file.id))
    const { error } = await supabase.storage.from(BUCKET).remove([file.storage_path])
    if (error) console.warn('Stored file was not removed:', error.message)
  },

  /** A link that works for a few minutes. With download set, the browser saves the file under that name. */
  async signedUrl(file: ProjectFile, opts: { download?: boolean } = {}): Promise<string> {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(file.storage_path, 300, opts.download ? { download: file.name } : undefined)
    if (error || !data) throw new Error(error?.message ?? 'Could not open the file.')
    return data.signedUrl
  },

  /** Stored object paths of a project's files, read before the project is deleted. */
  async storedPaths(projectId: string): Promise<string[]> {
    const { data } = await supabase.from('files').select('storage_path').eq('project_id', projectId)
    return (data ?? []).map((r: { storage_path: string }) => r.storage_path)
  },

  async removeObjects(paths: string[]): Promise<void> {
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100))
      if (error) console.warn('Some stored files were not removed:', error.message)
    }
  },
}
