import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CheckSquare, Flag } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { formatDate } from '@/lib/format'
import { projectsApi } from '@/features/projects/api'
import type { Project } from '@/features/projects/types'

interface Props {
  date: string | null
  projects: Project[]
  defaultProjectId?: string
  onClose: () => void
  onAddTask: (date: string) => void
}

/** Clicking an empty day: add a task (full form) or a milestone (name and project). */
export function AddOnDayDialog({ date, projects, defaultProjectId, onClose, onAddTask }: Props) {
  return (
    <Dialog open={Boolean(date)} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent title={date ? `Add to ${formatDate(date)}` : 'Add'}>
        {date ? <Form key={date} date={date} projects={projects} defaultProjectId={defaultProjectId} onClose={onClose} onAddTask={onAddTask} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function Form({ date, projects, defaultProjectId, onClose, onAddTask }: Props & { date: string }) {
  const qc = useQueryClient()
  const [mode, setMode] = useState<'choose' | 'milestone'>('choose')
  const [name, setName] = useState('')
  const [projectId, setProjectId] = useState(defaultProjectId || projects[0]?.id || '')
  const [error, setError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string>()
  const [busy, setBusy] = useState(false)

  if (mode === 'choose') {
    return (
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => onAddTask(date)} className="flex flex-col items-center gap-2 rounded border border-border px-3 py-5 text-sm font-semibold text-ink hover:border-navy hover:bg-page">
          <CheckSquare aria-hidden="true" strokeWidth={1.5} className="size-5 text-muted" /> Task due this day
        </button>
        <button type="button" onClick={() => setMode('milestone')} className="flex flex-col items-center gap-2 rounded border border-border px-3 py-5 text-sm font-semibold text-ink hover:border-navy hover:bg-page">
          <Flag aria-hidden="true" strokeWidth={1.5} className="size-5 text-muted" /> Milestone on this day
        </button>
      </div>
    )
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return setNameError('Enter a name.')
        setBusy(true)
        setError(null)
        try {
          await projectsApi.addMilestone(projectId, name.trim(), date)
          void qc.invalidateQueries({ queryKey: ['projects'] })
          void qc.invalidateQueries({ queryKey: ['activity'] })
          toast.success(`${name.trim()} added.`)
          onClose()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not add the milestone.')
        } finally {
          setBusy(false)
        }
      }}
    >
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="cal-ms-name" label="Milestone name" error={nameError}>
        <Input autoFocus autoComplete="off" maxLength={200} value={name} onChange={(e) => (setName(e.target.value), setNameError(undefined))} />
      </FormField>
      <FormField id="cal-ms-project" label="Project">
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={busy || !projectId}>
          {busy ? 'Adding…' : 'Add milestone'}
        </Button>
      </DialogFooter>
    </form>
  )
}
