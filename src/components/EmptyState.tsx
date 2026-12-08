import type { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: React.ReactNode
}

/** One line of explanation and at most one clear button. */
export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded border border-border bg-surface px-6 py-14 text-center">
      <Icon aria-hidden="true" strokeWidth={1.5} className="size-8 text-muted" />
      <h2 className="font-serif text-lg font-bold text-ink">{title}</h2>
      <p className="max-w-sm text-sm text-muted">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
