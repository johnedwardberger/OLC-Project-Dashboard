import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { filesApi } from './api'
import { downloadFile } from './download'
import { useRenameFile } from './hooks'
import { fileKind, formatBytes, withExtension } from './logic'
import type { ProjectFile } from './types'

export function PreviewDialog({ file, onOpenChange }: { file: ProjectFile | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={Boolean(file)} onOpenChange={onOpenChange}>
      <DialogContent
        title={file?.name ?? 'Preview'}
        description={file ? formatBytes(file.size) : undefined}
        className="flex max-w-5xl flex-col"
      >
        {file ? <Preview file={file} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function Preview({ file }: { file: ProjectFile }) {
  const kind = fileKind(file.name, file.mime)
  const { data: url, error, isLoading } = useQuery({
    queryKey: ['file-url', file.id],
    queryFn: () => filesApi.signedUrl(file),
    staleTime: 4 * 60_000,
    gcTime: 4 * 60_000,
  })

  return (
    <>
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? <Skeleton className="h-[calc(90vh-14rem)]" /> : null}
      {url ? (
        kind === 'pdf' ? (
          <iframe title={`Preview of ${file.name}`} src={url} className="h-[calc(90vh-14rem)] min-h-64 w-full rounded border border-border bg-page" />
        ) : (
          <div className="flex justify-center rounded border border-border bg-page p-2">
            <img src={url} alt={file.name} className="max-h-[calc(90vh-15rem)] max-w-full object-contain" />
          </div>
        )
      ) : null}
      <DialogFooter>
        {url ? (
          <Button asChild variant="secondary">
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" strokeWidth={1.5} /> Open in new tab
            </a>
          </Button>
        ) : null}
        <Button onClick={() => void downloadFile(file)}>
          <Download aria-hidden="true" strokeWidth={1.5} /> Download
        </Button>
      </DialogFooter>
    </>
  )
}

export function RenameFileDialog({ file, onOpenChange }: { file: ProjectFile | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={Boolean(file)} onOpenChange={onOpenChange}>
      <DialogContent
        title="Rename file"
        description="Only the name shown here changes. Links to the file keep working."
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          document.getElementById('file-name')?.focus()
        }}
      >
        {file ? <RenameForm key={file.id} file={file} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function RenameForm({ file, onDone }: { file: ProjectFile; onDone: () => void }) {
  const rename = useRenameFile(file.project_id)
  const [value, setValue] = useState(file.name)
  const [error, setError] = useState<string | undefined>()
  const [saveError, setSaveError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = withExtension(value, file.name)
    if (!value.trim()) return setError('Enter a name.')
    if (name.length > 255) return setError('Use 255 characters or fewer.')
    if (name === file.name) return onDone()
    try {
      await rename.mutateAsync({ id: file.id, name })
      toast.success('File renamed.')
      onDone()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not rename the file.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {saveError ? <Alert tone="error">{saveError}</Alert> : null}
      <FormField id="file-name" label="Name" error={error} hint="The file type stays the same if you leave off the extension.">
        <Input
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setError(undefined)
          }}
          onFocus={(e) => {
            // Select the name without its extension, the part people usually change.
            const dot = e.target.value.lastIndexOf('.')
            e.target.setSelectionRange(0, dot > 0 ? dot : e.target.value.length)
          }}
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={rename.isPending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}
