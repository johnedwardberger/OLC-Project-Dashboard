import * as React from 'react'
import { cn } from '@/lib/utils'

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'min-h-24 w-full rounded border border-border bg-surface px-3 py-2 text-[15px] text-ink placeholder:text-muted/70',
        'focus-visible:border-navy disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-off-track',
        className,
      )}
      {...props}
    />
  )
}
