import { cn } from '@/lib/utils'

interface AlertProps {
  tone?: 'info' | 'success' | 'error'
  children: React.ReactNode
  className?: string
}

export function Alert({ tone = 'info', children, className }: AlertProps) {
  const tones = {
    info: 'border-border bg-page text-ink',
    success: 'border-on-track/30 bg-on-track-tint text-on-track',
    error: 'border-off-track/30 bg-off-track-tint text-off-track',
  }
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded border px-3 py-2.5 text-sm', tones[tone], className)}>
      {children}
    </div>
  )
}
