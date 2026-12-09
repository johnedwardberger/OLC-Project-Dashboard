/** The bucket refuses anything larger, whatever the workspace setting says. */
export const HARD_LIMIT_MB = 50

/** File types the Files tab accepts, by extension. The bucket allows the same list. */
export const ALLOWED_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
  rtf: 'application/rtf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  msg: 'application/vnd.ms-outlook',
  vsdx: 'application/vnd.visio',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
}

/** For the file picker's accept attribute. */
export const ACCEPT = Object.keys(ALLOWED_TYPES)
  .map((e) => `.${e}`)
  .join(',')

export function extensionOf(name: string): string {
  const i = name.lastIndexOf('.')
  return i > 0 ? name.slice(i + 1).toLowerCase() : ''
}

/** The content type to store, chosen by extension so browsers that guess differently still agree with the bucket. */
export function mimeFor(name: string): string | null {
  return ALLOWED_TYPES[extensionOf(name)] ?? null
}

/** Returns why a file can't be uploaded, or null when it can. */
export function uploadProblem(file: { name: string; size: number }, maxMb: number): string | null {
  if (!mimeFor(file.name)) return `${file.name} is not a supported file type. Use PDF, Office documents, images or text files.`
  const limit = Math.min(maxMb, HARD_LIMIT_MB)
  if (file.size > limit * 1024 * 1024) return `${file.name} is larger than the ${limit} MB limit.`
  if (file.size === 0) return `${file.name} is empty.`
  return null
}

/**
 * The stored object's name: "<project id>/<random id>-<safe name>". The random
 * part keeps two files with the same name apart; the display name is kept
 * separately, so renaming never moves the object.
 */
export function storagePathFor(projectId: string, fileName: string, id: string): string {
  const ext = extensionOf(fileName)
  const base = (ext ? fileName.slice(0, -(ext.length + 1)) : fileName)
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80)
  return `${projectId}/${id}-${base || 'file'}${ext ? `.${ext}` : ''}`
}

/** Keep the extension when someone renames a file and leaves it off. */
export function withExtension(newName: string, oldName: string): string {
  const name = newName.trim()
  const ext = extensionOf(oldName)
  if (!ext || extensionOf(name) === ext) return name
  return `${name}.${ext}`
}

export type FileKind = 'pdf' | 'image' | 'doc' | 'sheet' | 'slides' | 'text' | 'other'

export function fileKind(name: string, mime = ''): FileKind {
  const ext = extensionOf(name)
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf'
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif'].includes(ext)) return 'image'
  if (['doc', 'docx', 'odt', 'rtf'].includes(ext)) return 'doc'
  if (['xls', 'xlsx', 'ods', 'csv'].includes(ext)) return 'sheet'
  if (['ppt', 'pptx', 'odp'].includes(ext)) return 'slides'
  if (['txt', 'md'].includes(ext)) return 'text'
  return 'other'
}

/** Browsers can show these in the preview. HEIC usually can't be displayed, so it downloads instead. */
export function canPreview(name: string, mime = ''): boolean {
  const kind = fileKind(name, mime)
  if (kind === 'pdf') return true
  return kind === 'image' && !['heic', 'heif'].includes(extensionOf(name))
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
  const mb = kb / 1024
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}
