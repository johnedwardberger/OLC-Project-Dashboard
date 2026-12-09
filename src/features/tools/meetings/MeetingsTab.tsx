import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, NotebookTabs, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/EmptyState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { NoteEditor } from '@/features/notes/NoteEditor'
import { meetingsApi } from '../hooks'
import type { Meeting } from '../types'
import { ActionItems } from './ActionItems'
import { parseAttendees } from './logic'
import { ImportMeetingButton } from '@/features/outlook/OutlookButtons'
import type { MeetingPick } from '@/features/outlook/logic'

const today = () => new Date().toLocaleDateString('en-CA')

export default function MeetingsTab({ projectId }: { projectId: string }) {
  const { data: meetings, isLoading, error } = meetingsApi.useList(projectId)
  const create = meetingsApi.useCreate(projectId)
  const [params, setParams] = useSearchParams()
  const requested = params.get('meeting')
  const list = useMemo(() => meetings ?? [], [meetings])
  const selected = list.find((m) => m.id === requested) ?? (requested ? undefined : list[0])

  const open = (id: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (id) next.set('meeting', id)
        else next.delete('meeting')
        return next
      },
      { replace: true },
    )

  const newMeeting = () =>
    create.mutate(
      { project_id: projectId, date: today(), title: '' },
      {
        onSuccess: (m) => {
          open(m.id)
          setTimeout(() => document.getElementById(`note-title-${m.id}`)?.focus(), 80)
        },
        onError: (e) => toast.error(e.message),
      },
    )

  const importMeeting = (m: MeetingPick) =>
    create.mutate(
      { project_id: projectId, date: m.date, title: m.title, attendees: m.attendees },
      {
        onSuccess: (created) => {
          open(created.id)
          toast.success(`Imported "${m.title}" with ${m.attendees.length} attendees.`)
        },
        onError: (e) => toast.error(e.message),
      },
    )

  if (isLoading) return <Skeleton className="h-80" aria-label="Loading meetings" />
  if (error) return <Alert tone="error">{error.message}</Alert>

  if (!list.length) {
    return (
      <EmptyState
        icon={NotebookTabs}
        title="No meeting notes yet"
        description="Keep dated notes with who attended. Checklist lines become action items you can turn into tasks."
        action={
          <div className="flex flex-wrap justify-center gap-2.5">
            <Button onClick={newMeeting} disabled={create.isPending}>
              <Plus aria-hidden="true" strokeWidth={1.5} /> New meeting notes
            </Button>
            <ImportMeetingButton onPick={importMeeting} disabled={create.isPending} />
          </div>
        }
      />
    )
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside aria-label="Meetings" className={cn('flex flex-col gap-3', requested && 'hidden lg:flex')}>
        <Button onClick={newMeeting} disabled={create.isPending}>
          <Plus aria-hidden="true" strokeWidth={1.5} /> New meeting notes
        </Button>
        <ImportMeetingButton onPick={importMeeting} disabled={create.isPending} />
        <ul className="overflow-hidden rounded border border-border bg-surface">
          {list.map((m) => {
            const active = m.id === selected?.id
            return (
              <li key={m.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => open(m.id)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'relative flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-page',
                    active && 'bg-page before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-brass',
                  )}
                >
                  <span className="text-[12px] text-muted">{formatDate(m.date)}</span>
                  <span className={cn('truncate text-sm font-semibold', m.title.trim() ? 'text-ink' : 'text-muted')}>
                    {m.title.trim() || 'Untitled meeting'}
                  </span>
                  {m.attendees.length ? <span className="truncate text-[12px] text-muted">{m.attendees.join(', ')}</span> : null}
                </button>
              </li>
            )
          })}
        </ul>
      </aside>
      <section aria-label="Meeting notes" className={cn('min-w-0 rounded border border-border bg-surface p-5 sm:p-6', !requested && 'hidden lg:block')}>
        <button type="button" onClick={() => open(null)} className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink lg:hidden">
          <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> All meetings
        </button>
        {selected ? (
          <OpenMeeting key={selected.id} meeting={selected} projectId={projectId} onDeleted={() => open(null)} />
        ) : (
          <p className="py-10 text-center text-sm text-muted">These meeting notes were deleted.</p>
        )}
      </section>
    </div>
  )
}

function OpenMeeting({ meeting, projectId, onDeleted }: { meeting: Meeting; projectId: string; onDeleted: () => void }) {
  const update = meetingsApi.useUpdate(projectId)
  const remove = meetingsApi.useRemove(projectId)
  const [date, setDate] = useState(meeting.date)
  const [attendees, setAttendees] = useState(meeting.attendees.join(', '))
  const [deleting, setDeleting] = useState(false)

  const saveField = (patch: Partial<Pick<Meeting, 'date' | 'attendees'>>) =>
    update.mutate({ id: meeting.id, patch }, { onError: (e) => toast.error(e.message) })

  return (
    <>
      <NoteEditor
        docId={meeting.id}
        title={meeting.title}
        content={meeting.notes}
        titlePlaceholder="Untitled meeting"
        titleLabel="Meeting title"
        onSave={({ title, content, text }) => update.mutateAsync({ id: meeting.id, patch: { title, notes: content, notes_text: text } })}
        meta={
          <span className="ml-auto">
            <Button size="sm" variant="ghost" className="text-off-track hover:bg-off-track-tint" onClick={() => setDeleting(true)}>
              <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete
            </Button>
          </span>
        }
        below={
          <div className="mt-3 grid gap-3 sm:grid-cols-[170px_minmax(0,1fr)]">
            <div className="flex flex-col gap-1">
              <label htmlFor={`meeting-date-${meeting.id}`} className="label-caps">
                Date
              </label>
              <Input
                id={`meeting-date-${meeting.id}`}
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value)
                  if (e.target.value) saveField({ date: e.target.value })
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`meeting-attendees-${meeting.id}`} className="label-caps">
                Attendees
              </label>
              <Input
                id={`meeting-attendees-${meeting.id}`}
                value={attendees}
                placeholder="Names, separated by commas"
                onChange={(e) => setAttendees(e.target.value)}
                onBlur={() => {
                  const list = parseAttendees(attendees)
                  setAttendees(list.join(', '))
                  if (list.join('\n') !== meeting.attendees.join('\n')) saveField({ attendees: list })
                }}
              />
            </div>
          </div>
        }
        footer={(editor) => <ActionItems editor={editor} projectId={projectId} />}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete these meeting notes?"
        description="They are removed for everyone. Tasks made from their action items stay. It can't be undone."
        confirmLabel="Delete meeting notes"
        onConfirm={async () => {
          await remove.mutateAsync(meeting.id)
          toast.success('Meeting notes deleted.')
          onDeleted()
        }}
      />
    </>
  )
}
