import { Dialog, DialogContent } from '@/components/ui/dialog'
import { SHORTCUTS } from './shortcuts'

export default function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const groups = ['General', 'Go to'] as const
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Keyboard shortcuts" description="Single-key shortcuts work when you're not typing in a field." className="max-w-2xl">
        <div className="grid gap-6 sm:grid-cols-2">
          {groups.map((g) => (
            <section key={g} aria-labelledby={`keys-${g}`}>
              <h3 id={`keys-${g}`} className="label-caps mb-2 font-sans">
                {g}
              </h3>
              <dl className="flex flex-col gap-2">
                {SHORTCUTS.filter((s) => s.group === g).map((s) => (
                  <div key={s.label} className="flex items-center justify-between gap-3 text-sm">
                    <dt className="text-ink">{s.label}</dt>
                    <dd className="flex shrink-0 items-center gap-1.5 text-[12px] text-muted">
                      {s.keys.map((combo, i) => (
                        <span key={i} className="inline-flex items-center gap-1">
                          {i > 0 ? <span>or</span> : null}
                          {combo.map((k, j) => (
                            <span key={j} className="inline-flex items-center gap-1">
                              {j > 0 && g === 'Go to' ? <span>then</span> : null}
                              <kbd className="min-w-6 rounded-sm border border-border bg-page px-1.5 py-0.5 text-center font-sans text-[12px] text-ink">
                                {k}
                              </kbd>
                            </span>
                          ))}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
