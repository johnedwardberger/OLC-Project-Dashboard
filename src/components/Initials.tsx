import { initialsFor } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Person } from '@/features/people/usePeople'

/** A small initials circle. The full name is in the tooltip and for screen readers. */
export function Initials({ person, className }: { person: Person | null | undefined; className?: string }) {
  if (!person) return null
  const name = person.display_name || person.email
  return (
    <span
      title={name}
      className={cn(
        'relative inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-page text-[10px] font-semibold text-ink',
        className,
      )}
    >
      <span aria-hidden="true">{person.avatar_initials || initialsFor(person.display_name, person.email)}</span>
      <span className="sr-only">{name}</span>
    </span>
  )
}
