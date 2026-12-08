import * as React from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, type = 'text', ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        'h-10 w-full rounded border border-border bg-surface px-3 text-[15px] text-ink placeholder:text-muted/70',
        'focus-visible:border-navy disabled:cursor-not-allowed disabled:opacity-60',
        'aria-[invalid=true]:border-off-track',
        className,
      )}
      {...props}
    />
  )
}
