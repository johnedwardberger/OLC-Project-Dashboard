import { toast } from 'sonner'
import { filesApi } from './api'
import type { ProjectFile } from './types'

/** Saves the file under its display name, through a link that expires in a few minutes. */
export async function downloadFile(file: ProjectFile) {
  try {
    const url = await filesApi.signedUrl(file, { download: true })
    const a = document.createElement('a')
    a.href = url
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Could not download the file.')
  }
}
