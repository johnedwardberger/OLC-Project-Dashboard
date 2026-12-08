import * as React from 'react'
import { Dialog as D } from 'radix-ui'
import { cn } from '@/lib/utils'

/** A side drawer, used for the sidebar on phones. */
export const Sheet = D.Root
export const SheetTrigger = D.Trigger
export const SheetClose = D.Close
export const SheetTitle = D.Title

export function SheetContent({ className, children, ...props }: React.ComponentProps<typeof D.Content>) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-ink/40" />
      <D.Content
        className={cn('fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] outline-none', className)}
        aria-describedby={undefined}
        {...props}
      >
        {children}
      </D.Content>
    </D.Portal>
  )
}
