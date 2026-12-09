import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatDistanceToNow, parseISO } from 'date-fns'
import { ChevronLeft, NotebookPen, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/EmptyState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import { useCreateNote, useDeleteNote, useNotes, usePinNote, useSaveNote } from './hooks'
import { matchesNote, noteSnippet, noteTitle, sortNotes } from './logic'
import { NoteEditor } from './NoteEditor'
import type { Note } from './types'

export function NotesTab({ projectId }: { projectId: string }) {
  const { data: notes, isLoading, error } = useNotes(projectId)
  const create = useCreateNote(projectId)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const sorted = useMemo(() => sortNotes(notes ?? []), [notes])
  const visible = useMemo(() => sorted.filter((n) => matchesNote(n, query)), [sorted, query])

  const requested = params.get('note')
  // On wide screens the newest note opens by default; on phones the list shows first.
  const selected = sorted.find((n) => n.id === requested) ?? (requested ? undefined : sorted[0])

  const open = (id: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (id) next.set('note', id)
        else next.delete('note')
        return next
      },
      { replace: true },
    )

  const newNote = () =>
    create.mutate(undefined, {
      onSuccess: (note) => {
        open(note.id)
        setQuery('')
        // Put the cursor in the title of the new note.
        setTimeout(() => document.getElementById(`note-title-${note.id}`)?.focus(), 50)
      },
      onError: (e) => toast.error(e.message),
    })

  if (isLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]" aria-busy="true" aria-label="Loading notes">
        <Skeleton className="h-64" />
        <Skeleton className="h-80" />
      </div>
    )
  }
  if (error) return <Alert tone="error">{error.message}</Alert>

  if (!sorted.length) {
    return (
      <EmptyState
        icon={NotebookPen}
        title="No notes yet"
        description="Keep meeting notes, decisions and ideas for this project in one place."
        action={
          <Button onClick={newNote} disabled={create.isPending}>
            <Plus aria-hidden="true" strokeWidth={1.5} /> New note
          </Button>
        }
      />
    )
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside aria-label="Notes" className={cn('flex flex-col gap-3', requested && 'hidden lg:flex')}>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              type="search"
              aria-label="Search notes"
              placeholder="Search notes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <Button onClick={newNote} disabled={create.isPending} aria-label="New note" title="New note" size="icon">
            <Plus aria-hidden="true" strokeWidth={1.5} />
          </Button>
        </div>
        {visible.length ? (
          <ul className="flex flex-col overflow-hidden rounded border border-border bg-surface">
            {visible.map((n) => (
              <NoteListItem key={n.id} note={n} active={n.id === selected?.id} onOpen={() => open(n.id)} />
            ))}
          </ul>
        ) : (
          <p className="rounded border border-border bg-surface px-4 py-6 text-center text-sm text-muted">No notes match “{query}”.</p>
        )}
      </aside>

      <section aria-label="Note" className={cn('min-w-0 rounded border border-border bg-surface p-5 sm:p-6', !requested && 'hidden lg:block')}>
        <button
          type="button"
          onClick={() => open(null)}
          className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink lg:hidden"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> All notes
        </button>
        {selected ? (
          <OpenNote key={selected.id} note={selected} projectId={projectId} onDeleted={() => open(null)} />
        ) : (
          <p className="py-10 text-center text-sm text-muted">This note was deleted.</p>
        )}
      </section>
    </div>
  )
}

function NoteListItem({ note, active, onOpen }: { note: Note; active: boolean; onOpen: () => void }) {
  const snippet = noteSnippet(note.content_text)
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'relative flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-page',
          active && 'bg-page before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-brass',
        )}
      >
        <span className="flex items-center gap-1.5">
          {note.pinned ? <Pin aria-label="Pinned" strokeWidth={1.75} className="size-3.5 shrink-0 text-brass" /> : null}
          <span className={cn('truncate text-sm font-semibold', note.title.trim() ? 'text-ink' : 'text-muted')}>{noteTitle(note)}</span>
        </span>
        {snippet ? <span className="line-clamp-2 text-[13px] text-muted">{snippet}</span> : null}
        <span className="text-[12px] text-muted">{formatDistanceToNow(parseISO(note.updated_at), { addSuffix: true })}</span>
      </button>
    </li>
  )
}

function OpenNote({ note, projectId, onDeleted }: { note: Note; projectId: string; onDeleted: () => void }) {
  const { data: people } = usePeople()
  const save = useSaveNote(projectId)
  const pin = usePinNote(projectId)
  const remove = useDeleteNote(projectId)
  const [deleting, setDeleting] = useState(false)
  const editedBy = note.updated_by ?? note.created_by

  return (
    <>
      <NoteEditor
        docId={note.id}
        title={note.title}
        content={note.content}
        onSave={({ title, content, text }) =>
          save.mutateAsync({ id: note.id, patch: { title, content, content_text: text } })
        }
        meta={
          <>
            <span>
              Edited {formatDistanceToNow(parseISO(note.updated_at), { addSuffix: true })}
              {editedBy ? ` by ${personName(people, editedBy)}` : ''}
            </span>
            <span className="ml-auto flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={note.pinned}
                onClick={() => pin.mutate({ id: note.id, pinned: !note.pinned }, { onError: (e) => toast.error(e.message) })}
              >
                {note.pinned ? (
                  <>
                    <PinOff aria-hidden="true" strokeWidth={1.5} /> Unpin
                  </>
                ) : (
                  <>
                    <Pin aria-hidden="true" strokeWidth={1.5} /> Pin
                  </>
                )}
              </Button>
              <Button size="sm" variant="ghost" className="text-off-track hover:bg-off-track-tint" onClick={() => setDeleting(true)}>
                <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete
              </Button>
            </span>
          </>
        }
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${noteTitle(note)}”?`}
        description="The note is removed for everyone. It can't be undone."
        confirmLabel="Delete note"
        onConfirm={async () => {
          await remove.mutateAsync(note.id)
          toast.success('Note deleted.')
          onDeleted()
        }}
      />
    </>
  )
}
