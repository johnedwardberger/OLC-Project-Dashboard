import * as React from 'react'
import { Dialog as D } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Dialog = D.Root
export const DialogTrigger = D.Trigger
export const DialogClose = D.Close

interface DialogContentProps extends React.ComponentProps<typeof D.Content> {
  title: string
  description?: React.ReactNode
}

export function DialogContent({ className, children, title, description, ...props }: DialogContentProps) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-ink/40" />
      <D.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded border border-border bg-surface p-6 outline-none',
          className,
        )}
        aria-describedby={description ? undefined : undefined}
        {...props}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <D.Title className="font-serif text-xl font-normal text-ink">{title}</D.Title>
            <div aria-hidden="true" className="mt-2 h-px w-10 bg-brass" />
            {description ? <D.Description className="mt-3 text-sm text-muted">{description}</D.Description> : null}
          </div>
          <D.Close className="-mt-1 -mr-2 rounded p-2 text-muted hover:bg-page" aria-label="Close">
            <X aria-hidden="true" strokeWidth={1.5} className="size-4" />
          </D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  )
}

export function DialogFooter({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 flex flex-wrap justify-end gap-2.5">{children}</div>
}
