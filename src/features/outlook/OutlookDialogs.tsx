import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { addDays, format, parseISO } from 'date-fns'
import { CalendarDays, Loader2, MapPin, Search, Users } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { listMeetings, searchPeople } from './graph'
import type { MeetingPick, PersonPick } from './logic'

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

const iso = (d: Date) => format(d, 'yyyy-MM-dd')

/** Search people in Outlook (people you work with and the company directory) and pick one. */
export function OutlookPeopleDialog({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (p: PersonPick) => void }) {
  const [query, setQuery] = useState('')
  const q = useDebounced(query.trim(), 300)
  const { data, error, isFetching } = useQuery({
    queryKey: ['outlook', 'people', q],
    queryFn: () => searchPeople(q),
    enabled: open && q.length >= 2,
    staleTime: 5 * 60_000,
    retry: false,
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Find someone in Outlook"
        description="People you work with and your company directory. Nothing is saved until you add the contact."
        className="max-w-lg"
      >
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name or email"
              aria-label="Search Outlook people"
              className="pl-9"
            />
          </div>
          {error ? <Alert tone="error">{error.message}</Alert> : null}
          <div aria-live="polite" className="min-h-40">
            {q.length < 2 ? (
              <p className="text-sm text-muted">Type at least 2 letters. The first time, Microsoft asks you to sign in with your work account.</p>
            ) : isFetching && !data ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Loader2 aria-hidden="true" className="size-4 animate-spin" /> Searching Outlook…
              </p>
            ) : data && !data.length ? (
              <p className="text-sm text-muted">No one found for "{q}".</p>
            ) : (
              <ul className="flex max-h-80 flex-col overflow-y-auto rounded border border-border">
                {(data ?? []).map((p) => (
                  <li key={p.email || p.name} className="border-b border-border last:border-b-0">
                    <button
                      type="button"
                      onClick={() => {
                        onPick(p)
                        onOpenChange(false)
                      }}
                      className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-page focus-visible:bg-page"
                    >
                      <span className="text-sm font-semibold text-ink">{p.name}</span>
                      <span className="text-[12px] text-muted">{[p.role, p.organization, p.email].filter(Boolean).join(' · ')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Pick a meeting from your Outlook calendar, from two weeks back to a month ahead. */
export function OutlookMeetingDialog({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (m: MeetingPick) => void }) {
  const [from, to] = useMemo(() => [iso(addDays(new Date(), -14)), iso(addDays(new Date(), 30))], [])
  const [filter, setFilter] = useState('')
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['outlook', 'meetings', from, to],
    queryFn: () => listMeetings(from, to),
    enabled: open,
    staleTime: 2 * 60_000,
    retry: false,
  })
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase()
    return (data ?? []).filter((m) => !f || m.title.toLowerCase().includes(f) || m.attendees.some((a) => a.toLowerCase().includes(f)))
  }, [data, filter])
  const todayIso = iso(new Date())

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Import a meeting from Outlook"
        description="Creates meeting notes with the meeting's title, date and attendees."
        className="max-w-xl"
      >
        <div className="flex flex-col gap-3">
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by title or attendee" aria-label="Filter meetings" />
          {error ? (
            <Alert tone="error">
              {error.message}{' '}
              <Button variant="link" onClick={() => void refetch()}>
                Try again
              </Button>
            </Alert>
          ) : null}
          <div aria-live="polite" className="min-h-40">
            {isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Loader2 aria-hidden="true" className="size-4 animate-spin" /> Reading your calendar… Microsoft may ask you to sign in.
              </p>
            ) : data && !shown.length ? (
              <p className="text-sm text-muted">
                No meetings {filter ? 'match' : 'between ' + format(parseISO(from), 'MMM d') + ' and ' + format(parseISO(to), 'MMM d')}.
              </p>
            ) : (
              <ul className="flex max-h-96 flex-col overflow-y-auto rounded border border-border">
                {shown.map((m) => (
                  <li key={m.id} className="border-b border-border last:border-b-0">
                    <button
                      type="button"
                      onClick={() => {
                        onPick(m)
                        onOpenChange(false)
                      }}
                      className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-page focus-visible:bg-page"
                    >
                      <span className="text-sm font-semibold text-ink">{m.title}</span>
                      <span className="flex flex-wrap items-center gap-x-3 text-[12px] text-muted">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
                          {format(parseISO(m.date), 'EEE MMM d')}
                          {m.time ? `, ${m.time}` : ''}
                          {m.date === todayIso ? ' (today)' : ''}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
                          {m.attendees.length} {m.attendees.length === 1 ? 'person' : 'people'}
                        </span>
                        {m.location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
                            {m.location}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
