import { CheckSquare, Gauge, MessageSquarePlus, Plus, Search, SquarePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useGlobalActions } from './context'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** Search (opens the command palette) and the "+ New" menu, in the top bar. */
export function TopBarActions() {
  const a = useGlobalActions()
  return (
    <>
      <button
        type="button"
        onClick={() => a.openPalette()}
        className="flex h-10 items-center gap-2 rounded border border-border bg-surface px-3 text-sm text-muted hover:text-ink max-sm:w-10 max-sm:justify-center max-sm:px-0 sm:w-64"
        aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
      >
        <Search aria-hidden="true" strokeWidth={1.5} className="size-4 shrink-0" />
        <span className="flex-1 text-left max-sm:sr-only">Search</span>
        <kbd aria-hidden="true" className="hidden rounded-sm border border-border px-1.5 text-[11px] sm:inline">
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="max-sm:w-10 max-sm:px-0">
            <Plus aria-hidden="true" strokeWidth={1.5} />
            <span className="max-sm:sr-only">New</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem onSelect={a.newTask}>
            <CheckSquare aria-hidden="true" strokeWidth={1.5} /> Task
            <kbd className="ml-auto text-[11px] text-muted">N</kbd>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={a.newProject}>
            <SquarePlus aria-hidden="true" strokeWidth={1.5} /> Project
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={a.postUpdate}>
            <MessageSquarePlus aria-hidden="true" strokeWidth={1.5} /> Status update
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={a.logMetric}>
            <Gauge aria-hidden="true" strokeWidth={1.5} /> Metric value
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
