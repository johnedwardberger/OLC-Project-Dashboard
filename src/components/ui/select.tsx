import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: 'default' | 'sm'
  wrapperClassName?: string
}

/** A native select styled to match Input: dependable on phones and with screen readers. */
export function Select({ className, wrapperClassName, size = 'default', children, ...props }: SelectProps) {
  return (
    <div className={cn('relative', wrapperClassName)}>
      <select
        className={cn(
          'w-full appearance-none rounded border border-border bg-surface pr-8 text-ink',
          'focus-visible:border-navy disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-off-track',
          size === 'sm' ? 'h-8 pl-2 text-[13px]' : 'h-10 pl-3 text-[15px]',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        strokeWidth={1.5}
        className={cn('pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted', size === 'sm' ? 'size-3.5' : 'size-4')}
      />
    </div>
  )
}
