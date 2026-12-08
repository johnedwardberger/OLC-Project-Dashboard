import { cn } from '@/lib/utils'

/** The square brass "O" monogram from the Direction D mockup. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-[30px] shrink-0 items-center justify-center border-[1.5px] border-brass font-serif text-base font-bold text-brass',
        className,
      )}
    >
      O
    </span>
  )
}
