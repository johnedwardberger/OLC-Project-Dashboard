import { lazy, Suspense, useState } from 'react'
import { CalendarPlus, UserSearch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { outlookEnabled } from './config'
import type { MeetingPick, PersonPick } from './logic'

// The Microsoft sign-in library loads only when someone opens one of these.
const OutlookPeopleDialog = lazy(() => import('./OutlookDialogs').then((m) => ({ default: m.OutlookPeopleDialog })))
const OutlookMeetingDialog = lazy(() => import('./OutlookDialogs').then((m) => ({ default: m.OutlookMeetingDialog })))

/** "Find in Outlook" for the contact form. Hidden until Outlook is set up. */
export function FindInOutlookButton({ onPick }: { onPick: (p: PersonPick) => void }) {
  const [open, setOpen] = useState(false)
  if (!outlookEnabled) return null
  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)} className="self-start">
        <UserSearch aria-hidden="true" strokeWidth={1.5} /> Fill in from Outlook
      </Button>
      {open ? (
        <Suspense fallback={null}>
          <OutlookPeopleDialog open={open} onOpenChange={setOpen} onPick={onPick} />
        </Suspense>
      ) : null}
    </>
  )
}

/** "Import from Outlook" for the Meetings tool. Hidden until Outlook is set up. */
export function ImportMeetingButton({ onPick, disabled }: { onPick: (m: MeetingPick) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  if (!outlookEnabled) return null
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOpen(true)} disabled={disabled}>
        <CalendarPlus aria-hidden="true" strokeWidth={1.5} /> Import from Outlook
      </Button>
      {open ? (
        <Suspense fallback={null}>
          <OutlookMeetingDialog open={open} onOpenChange={setOpen} onPick={onPick} />
        </Suspense>
      ) : null}
    </>
  )
}
