import { useEffect, useMemo, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import {
  CloudUpload,
  Download,
  Eye,
  File as FileIcon,
  FileImage,
  FileSpreadsheet,
  FileText,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Presentation,
  Search,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import { useAppSettings } from '@/features/settings/useAppSettings'
import { useDeleteFile, useFiles, useUploads, type Upload } from './hooks'
import { ACCEPT, HARD_LIMIT_MB, canPreview, fileKind, formatBytes, uploadProblem, type FileKind } from './logic'
import { PreviewDialog, RenameFileDialog } from './FileDialogs'
import { downloadFile } from './download'
import type { ProjectFile } from './types'

const KIND_ICON: Record<FileKind, { icon: LucideIcon; className: string; label: string }> = {
  pdf: { icon: FileText, className: 'text-off-track', label: 'PDF' },
  image: { icon: FileImage, className: 'text-brass', label: 'Image' },
  doc: { icon: FileText, className: 'text-navy', label: 'Document' },
  sheet: { icon: FileSpreadsheet, className: 'text-on-track', label: 'Spreadsheet' },
  slides: { icon: Presentation, className: 'text-at-risk', label: 'Presentation' },
  text: { icon: FileText, className: 'text-muted', label: 'Text' },
  other: { icon: FileIcon, className: 'text-muted', label: 'File' },
}

export function FileTypeIcon({ name, mime, className }: { name: string; mime?: string; className?: string }) {
  const k = KIND_ICON[fileKind(name, mime)]
  const Icon = k.icon
  return <Icon role="img" aria-label={k.label} strokeWidth={1.5} className={cn('size-5 shrink-0', k.className, className)} />
}

export function FilesTab({ projectId }: { projectId: string }) {
  const { data: files, isLoading, error } = useFiles(projectId)
  const { data: settings } = useAppSettings()
  const { data: people } = usePeople()
  const { uploads, add, cancel, dismiss, busy } = useUploads(projectId)
  const remove = useDeleteFile(projectId)
  const [query, setQuery] = useState('')
  const [previewing, setPreviewing] = useState<ProjectFile | null>(null)
  const [renaming, setRenaming] = useState<ProjectFile | null>(null)
  const [deleting, setDeleting] = useState<ProjectFile | null>(null)
  const maxMb = Math.min(settings?.max_upload_mb ?? HARD_LIMIT_MB, HARD_LIMIT_MB)

  // Leaving mid-upload would cut the upload off, so ask first.
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  const accept = (list: FileList | File[]) => {
    const ok: File[] = []
    for (const f of Array.from(list)) {
      const problem = uploadProblem(f, maxMb)
      if (problem) toast.error(problem)
      else ok.push(f)
    }
    if (ok.length) add(ok)
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (files ?? []).filter((f) => !q || f.name.toLowerCase().includes(q))
  }, [files, query])

  const open = (f: ProjectFile) => (canPreview(f.name, f.mime) ? setPreviewing(f) : void downloadFile(f))

  return (
    <div className="flex flex-col gap-5">
      <DropZone onFiles={accept} maxMb={maxMb} />

      {uploads.length ? (
        <ul aria-label="Uploads" className="flex flex-col gap-2">
          {uploads.map((u) => (
            <UploadRow key={u.key} upload={u} onCancel={() => cancel(u.key)} onDismiss={() => dismiss(u.key)} />
          ))}
        </ul>
      ) : null}

      {isLoading ? (
        <Skeleton className="h-48" aria-label="Loading files" />
      ) : error ? (
        <Alert tone="error">{error.message}</Alert>
      ) : files?.length ? (
        <section aria-label="Files" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="label-caps font-sans">
              {files.length} {files.length === 1 ? 'file' : 'files'}
            </h2>
            {files.length > 6 ? (
              <div className="relative w-full sm:w-64">
                <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <Input type="search" aria-label="Search files" placeholder="Search files" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
              </div>
            ) : null}
          </div>
          {visible.length ? (
            <ul className="overflow-hidden rounded border border-border bg-surface">
              {visible.map((f) => (
                <li key={f.id} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 hover:bg-page/60">
                  <FileTypeIcon name={f.name} mime={f.mime} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-4">
                    <button
                      type="button"
                      onClick={() => open(f)}
                      className="min-w-0 truncate text-left text-sm font-semibold text-ink hover:text-navy hover:underline sm:flex-1"
                      title={f.name}
                    >
                      {f.name}
                    </button>
                    <span className="flex gap-3 text-[13px] text-muted sm:contents">
                      <span className="sm:w-20 sm:text-right">{formatBytes(f.size)}</span>
                      <span className="truncate sm:w-36">{personName(people, f.uploaded_by)}</span>
                      <span className="whitespace-nowrap sm:w-24">{format(parseISO(f.created_at), 'MMM d, yyyy')}</span>
                    </span>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded text-muted hover:bg-page hover:text-ink"
                      aria-label={`Actions for ${f.name}`}
                    >
                      <MoreHorizontal aria-hidden="true" strokeWidth={1.5} className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {canPreview(f.name, f.mime) ? (
                        <DropdownMenuItem onSelect={() => setPreviewing(f)}>
                          <Eye aria-hidden="true" strokeWidth={1.5} /> Preview
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem onSelect={() => void downloadFile(f)}>
                        <Download aria-hidden="true" strokeWidth={1.5} /> Download
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setRenaming(f)}>
                        <Pencil aria-hidden="true" strokeWidth={1.5} /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => setDeleting(f)} className="text-off-track [&_svg]:!text-off-track">
                        <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded border border-border bg-surface px-4 py-6 text-center text-sm text-muted">No files match “{query}”.</p>
          )}
        </section>
      ) : !uploads.length ? (
        <p className="flex items-center justify-center gap-2 py-4 text-sm text-muted">
          <Paperclip aria-hidden="true" strokeWidth={1.5} className="size-4" /> No files yet. Contracts, drawings and photos for this project go here.
        </p>
      ) : null}

      <PreviewDialog file={previewing} onOpenChange={(o) => !o && setPreviewing(null)} />
      <RenameFileDialog file={renaming} onOpenChange={(o) => !o && setRenaming(null)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? 'file'}?`}
        description="The file is removed for everyone. It can't be undone."
        confirmLabel="Delete file"
        onConfirm={async () => {
          if (!deleting) return
          await remove.mutateAsync(deleting)
          toast.success('File deleted.')
          setDeleting(null)
        }}
      />
    </div>
  )
}

function DropZone({ onFiles, maxMb }: { onFiles: (files: FileList) => void; maxMb: number }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const depth = useRef(0)

  return (
    <div
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        depth.current += 1
        setOver(true)
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        depth.current = 0
        setOver(false)
        if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files)
      }}
      className={cn(
        'flex flex-col items-center gap-2 rounded border-2 border-dashed px-6 py-8 text-center transition-colors',
        over ? 'border-navy bg-navy/5' : 'border-border bg-surface',
      )}
    >
      <CloudUpload aria-hidden="true" strokeWidth={1.5} className={cn('size-8', over ? 'text-navy' : 'text-muted')} />
      <p className="text-sm text-ink">
        <span className="hidden sm:inline">Drag files here, or </span>
        <button type="button" onClick={() => input.current?.click()} className="font-semibold text-navy underline underline-offset-4 sm:font-semibold">
          <span className="sm:hidden">Choose files to upload</span>
          <span className="hidden sm:inline">browse</span>
        </button>
      </p>
      <p className="text-[13px] text-muted">PDF, Office documents, images and text files, up to {maxMb} MB each.</p>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}

function UploadRow({ upload: u, onCancel, onDismiss }: { upload: Upload; onCancel: () => void; onDismiss: () => void }) {
  const pct = Math.round(u.progress * 100)
  return (
    <li className={cn('flex items-center gap-3 rounded border bg-surface px-4 py-3', u.state === 'error' ? 'border-off-track/40' : 'border-border')}>
      <FileTypeIcon name={u.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="truncate font-semibold text-ink">{u.name}</span>
          <span className="shrink-0 text-[13px] text-muted">
            {u.state === 'waiting' ? 'Waiting…' : u.state === 'uploading' ? `${pct}% of ${formatBytes(u.size)}` : null}
          </span>
        </div>
        {u.state === 'error' ? (
          <p role="alert" className="text-[13px] font-medium text-off-track">
            {u.error}
          </p>
        ) : (
          <div
            role="progressbar"
            aria-label={`Uploading ${u.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="h-1.5 overflow-hidden rounded-full bg-page"
          >
            <div className="h-full rounded-full bg-navy transition-[width] duration-200" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <Button
        size="icon"
        variant="ghost"
        className="size-8"
        onClick={u.state === 'error' ? onDismiss : onCancel}
        aria-label={u.state === 'error' ? `Dismiss ${u.name}` : `Cancel upload of ${u.name}`}
        title={u.state === 'error' ? 'Dismiss' : 'Cancel upload'}
      >
        <X aria-hidden="true" strokeWidth={1.5} />
      </Button>
    </li>
  )
}
