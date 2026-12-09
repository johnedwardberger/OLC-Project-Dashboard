import { useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/EmptyState'
import { cn } from '@/lib/utils'
import { useUpdateProject } from '@/features/projects/hooks'
import type { Project } from '@/features/projects/types'
import { RECOMMENDED_TOOLS, TOOLS, isToolOn, toggleTool, toolDef, type ToolKey } from './registry'

/** Switches for each optional tool. Changes save straight away. */
export function ToolsDialog({ project, open, onOpenChange }: { project: Project; open: boolean; onOpenChange: (o: boolean) => void }) {
  const update = useUpdateProject()
  const set = (key: ToolKey, on: boolean) =>
    update.mutate({ id: project.id, patch: { enabled_tools: toggleTool(project.enabled_tools, key, on) } })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Tools"
        description="Turn on the tools this project needs. Each one adds a tab. Turning a tool off hides its tab but keeps its data."
        className="max-w-lg"
      >
        <ul className="flex flex-col divide-y divide-border rounded border border-border">
          {TOOLS.map((t) => {
            const on = isToolOn(project.enabled_tools, t.key)
            const Icon = t.icon
            return (
              <li key={t.key} className="flex items-center gap-3 px-4 py-3">
                <Icon aria-hidden="true" strokeWidth={1.5} className="size-5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p id={`tool-${t.key}`} className="text-sm font-semibold text-ink">
                    {t.label}
                  </p>
                  <p className="text-[13px] text-muted">{t.description}</p>
                </div>
                <Switch checked={on} labelledBy={`tool-${t.key}`} onChange={(v) => set(t.key, v)} />
              </li>
            )
          })}
        </ul>
        <DialogFooter>
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Switch({ checked, onChange, labelledBy }: { checked: boolean; onChange: (v: boolean) => void; labelledBy: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors',
        checked ? 'border-navy bg-navy' : 'border-border bg-page',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('inline-block size-4 rounded-full bg-white transition-transform', checked ? 'translate-x-5' : 'translate-x-1 border border-border')}
      />
    </button>
  )
}

const dismissKey = (projectId: string) => `olc.recommended-tools-dismissed.${projectId}`

/** Offered on a project with no tools switched on yet. */
export function RecommendedToolsBanner({ project, onChoose }: { project: Project; onChoose: () => void }) {
  const update = useUpdateProject()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(dismissKey(project.id)) === '1')
  if (dismissed || project.enabled_tools.length > 0) return null

  const names = RECOMMENDED_TOOLS.map((k) => toolDef(k)?.label.toLowerCase()).join(' and ')
  return (
    <div className="flex flex-wrap items-center gap-3 rounded border border-border bg-surface px-4 py-3">
      <Sparkles aria-hidden="true" strokeWidth={1.5} className="size-5 shrink-0 text-brass" />
      <p className="min-w-0 flex-1 text-sm text-ink">
        Most projects use the <strong className="font-semibold">{names}</strong> tools.
      </p>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          onClick={() =>
            update.mutate(
              { id: project.id, patch: { enabled_tools: RECOMMENDED_TOOLS } },
              { onSuccess: () => toast.success('Risks and Meetings are on. Find them in the tabs above.') },
            )
          }
        >
          Turn on recommended tools
        </Button>
        <Button size="sm" variant="secondary" onClick={onChoose}>
          Choose tools
        </Button>
        <button
          type="button"
          aria-label="Dismiss"
          title="Dismiss"
          onClick={() => {
            localStorage.setItem(dismissKey(project.id), '1')
            setDismissed(true)
          }}
          className="rounded p-1.5 text-muted hover:bg-page hover:text-ink"
        >
          <X aria-hidden="true" strokeWidth={1.5} className="size-4" />
        </button>
      </div>
    </div>
  )
}

/** Shows the tool, or a way to switch it on when someone follows a link to a tool that's off. */
export function ToolGate({ project, tool, children }: { project: Project; tool: ToolKey; children: React.ReactNode }) {
  const update = useUpdateProject()
  if (isToolOn(project.enabled_tools, tool)) return <>{children}</>
  const def = toolDef(tool)
  if (!def) return null
  return (
    <EmptyState
      icon={def.icon}
      title={`${def.label} is off for this project`}
      description={def.description + '.'}
      action={
        <Button onClick={() => update.mutate({ id: project.id, patch: { enabled_tools: toggleTool(project.enabled_tools, tool, true) } })}>
          Turn on {def.label}
        </Button>
      }
    />
  )
}
