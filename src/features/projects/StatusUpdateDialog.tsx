import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { HEALTH_OPTIONS, healthStyles, type Health } from '@/lib/health'
import { cn } from '@/lib/utils'
import { usePostStatusUpdate } from './hooks'
import type { Project } from './types'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: Project
}

export function StatusUpdateDialog({ open, onOpenChange, project }: Props) {
  // Remounting the form each time the dialog opens resets it to the project's current health.
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Post status update"
        description={`Where does ${project.name} stand? Your update sets the project's health.`}
        className="max-w-lg"
      >
        {open ? <StatusUpdateForm project={project} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function StatusUpdateForm({ project, onDone }: { project: Project; onDone: () => void }) {
  const post = usePostStatusUpdate(project.id)
  const [health, setHealth] = useState<Health>(project.health)
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [bodyError, setBodyError] = useState<string | undefined>()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!body.trim()) {
      setBodyError('Write a short update.')
      return
    }
    try {
      await post.mutateAsync({ body: body.trim(), health })
      toast.success('Status update posted.')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post the update.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-semibold text-ink">Health</legend>
        <div className="grid grid-cols-3 gap-2">
          {HEALTH_OPTIONS.map((h) => {
            const s = healthStyles[h.value]
            const checked = health === h.value
            return (
              <label
                key={h.value}
                className={cn(
                  'flex cursor-pointer items-center justify-center gap-2 rounded border px-2 py-2 text-[13px] font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-navy',
                  checked ? cn(s.text, s.tint, s.border) : 'border-border text-muted hover:bg-page',
                )}
              >
                <input
                  type="radio"
                  name="health"
                  value={h.value}
                  checked={checked}
                  onChange={() => setHealth(h.value)}
                  className="sr-only"
                />
                <span aria-hidden="true" className={cn('size-2 rounded-full', s.dot)} />
                {h.label}
              </label>
            )
          })}
        </div>
      </fieldset>
      <FormField id="status-body" label="Update" error={bodyError} hint="What happened, what's next, and anything blocking progress.">
        <Textarea
          rows={6}
          autoFocus
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            if (bodyError) setBodyError(undefined)
          }}
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={post.isPending}>
          {post.isPending ? 'Posting…' : 'Post update'}
        </Button>
      </DialogFooter>
    </form>
  )
}
