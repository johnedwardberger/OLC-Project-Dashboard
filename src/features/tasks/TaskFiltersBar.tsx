import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { usePeople } from '@/features/people/usePeople'
import type { Project } from '@/features/projects/types'
import { PRIORITIES, emptyTaskFilters, taskFilterCount, type TaskFilters } from './logic'
import type { TaskPriority } from './types'

interface Props {
  filters: TaskFilters
  onChange: (f: TaskFilters) => void
  /** Show a project filter (global views). */
  projects?: Project[]
  children?: React.ReactNode
}

export function TaskFiltersBar({ filters, onChange, projects, children }: Props) {
  const { data: people } = usePeople()
  const set = <K extends keyof TaskFilters>(k: K, v: TaskFilters[K]) => onChange({ ...filters, [k]: v })
  const sel = (active: string) => cn('h-9 min-w-32', active ? 'border-navy font-semibold' : '')
  return (
    <div role="search" aria-label="Filter tasks" className="flex flex-wrap items-end gap-2.5">
      <div className="relative w-full sm:w-52">
        <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          aria-label="Search tasks"
          placeholder="Search tasks"
          value={filters.search}
          onChange={(e) => set('search', e.target.value)}
          className="h-9 pl-8 text-sm"
        />
      </div>
      {projects ? (
        <Select size="sm" aria-label="Filter by project" value={filters.project} onChange={(e) => set('project', e.target.value)} className={sel(filters.project)} wrapperClassName="w-[calc(50%-5px)] sm:w-auto">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      ) : null}
      <Select size="sm" aria-label="Filter by assignee" value={filters.assignee} onChange={(e) => set('assignee', e.target.value)} className={sel(filters.assignee)} wrapperClassName="w-[calc(50%-5px)] sm:w-auto">
        <option value="">Anyone</option>
        <option value="none">Unassigned</option>
        {(people ?? []).map((p) => (
          <option key={p.id} value={p.id}>
            {p.display_name || p.email}
          </option>
        ))}
      </Select>
      <Select
        size="sm"
        aria-label="Filter by priority"
        value={filters.priority}
        onChange={(e) => set('priority', e.target.value as '' | TaskPriority)}
        className={sel(filters.priority)}
        wrapperClassName="w-[calc(50%-5px)] sm:w-auto"
      >
        <option value="">Any priority</option>
        {PRIORITIES.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </Select>
      {children}
      {taskFilterCount(filters) ? (
        <Button variant="link" size="sm" onClick={() => onChange(emptyTaskFilters)}>
          Clear filters
        </Button>
      ) : null}
    </div>
  )
}
