interface Props {
  title: string
  id: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}

/** The frame every dashboard widget uses, so widgets can later be rearranged freely. */
export function Widget({ title, id, action, children, className }: Props) {
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 id={id} className="font-serif text-lg font-bold text-ink">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}
