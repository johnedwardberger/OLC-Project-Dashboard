import { memo, useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Download, FolderKanban, Plus, Search, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { SampleProjectButton } from './SampleProjectButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { HEALTH_OPTIONS, healthStyles, type Health } from '@/lib/health'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import { phaseOptions, useAppSettings } from '@/features/settings/useAppSettings'
import { useProjects, useUpdateProject } from './hooks'
import { activeFilterCount, allTags, emptyFilters, filterProjects, sortProjects, type ProjectFilters, type Sort, type SortKey } from './list-logic'
import { ProjectFormDialog } from './ProjectFormDialog'
import { downloadCsv } from '@/lib/csv'
import { exportFileName, projectsCsv } from '@/features/export/csvExports'
import { StaleFlag } from '@/features/tracking/AlertFlags'
import { useStaleProjects } from '@/features/tracking/alerts'
import type { Project, ProjectPatch } from './types'

const columns: { key: SortKey | null; label: string; className?: string }[] = [
  { key: 'name', label: 'Project', className: 'min-w-[220px]' },
  { key: 'phase', label: 'Phase' },
  { key: 'health', label: 'Health' },
  { key: 'lead', label: 'Lead' },
  { key: 'start_date', label: 'Start' },
  { key: 'target_date', label: 'Target' },
  { key: null, label: 'Tags', className: 'min-w-[150px]' },
]

export default function ProjectsPage() {
  const { data: projects, isLoading, error } = useProjects()
  const { data: people } = usePeople()
  const { data: settings } = useAppSettings()
  const [filters, setFilters] = useState<ProjectFilters>(emptyFilters)
  const [sort, setSort] = useState<Sort>({ key: 'name', dir: 'asc' })
  const [creating, setCreating] = useState(false)
  const stale = useStaleProjects()

  const phases = useMemo(() => phaseOptions(settings, ...(projects ?? []).map((p) => p.phase)), [settings, projects])
  const tags = useMemo(() => allTags(projects ?? []), [projects])
  const deferredFilters = useDeferredValue(filters)
  const rows = useMemo(
    () =>
      sortProjects(filterProjects(projects ?? [], deferredFilters), sort, {
        phaseOrder: phases,
        leadName: (id) => personName(people, id, ''),
      }),
    [projects, deferredFilters, sort, phases, people],
  )
  const set = <K extends keyof ProjectFilters>(k: K, v: ProjectFilters[K]) => setFilters((f) => ({ ...f, [k]: v }))
  const filterCount = activeFilterCount(filters)
  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))

  const hasAny = (projects?.length ?? 0) > 0

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={hasAny ? `${rows.length} of ${projects?.length} ${projects?.length === 1 ? 'project' : 'projects'}` : undefined}
        actions={
          <>
            <Button variant="secondary" asChild>
              <Link to="/import?type=projects">
                <Upload aria-hidden="true" strokeWidth={1.5} /> Import from Excel
              </Link>
            </Button>
            {hasAny ? (
              <Button
                variant="secondary"
                onClick={() => {
                  downloadCsv(exportFileName('projects'), projectsCsv(rows, people))
                  toast.success(`Exported ${rows.length} ${rows.length === 1 ? 'project' : 'projects'}.`)
                }}
                disabled={!rows.length}
              >
                <Download aria-hidden="true" strokeWidth={1.5} /> Export CSV
              </Button>
            ) : null}
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" strokeWidth={1.5} /> New project
            </Button>
          </>
        }
      />

      {error ? <Alert tone="error">{error.message}</Alert> : null}

      {isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading projects">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : !hasAny && !error ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create your first project to track its phase, health, milestones and updates, or explore a sample project first."
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button onClick={() => setCreating(true)}>New project</Button>
              <SampleProjectButton />
            </div>
          }
        />
      ) : hasAny ? (
        <div className="flex flex-col gap-4">
          <div role="search" aria-label="Filter projects" className="flex flex-wrap items-end gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
              <Input
                type="search"
                aria-label="Search projects"
                placeholder="Search name, client or tag"
                value={filters.search}
                onChange={(e) => set('search', e.target.value)}
                className="h-9 pl-8 text-sm"
              />
            </div>
            <FilterSelect label="Phase" value={filters.phase} onChange={(v) => set('phase', v)}>
              <option value="">All phases</option>
              {phases.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </FilterSelect>
            <FilterSelect label="Health" value={filters.health} onChange={(v) => set('health', v as '' | Health)}>
              <option value="">Any health</option>
              {HEALTH_OPTIONS.map((h) => (
                <option key={h.value} value={h.value}>
                  {h.label}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Lead" value={filters.lead} onChange={(v) => set('lead', v)}>
              <option value="">Any lead</option>
              <option value="none">No lead</option>
              {(people ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name || p.email}
                </option>
              ))}
            </FilterSelect>
            {tags.length ? (
              <FilterSelect label="Tag" value={filters.tag} onChange={(v) => set('tag', v)}>
                <option value="">Any tag</option>
                {tags.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </FilterSelect>
            ) : null}
            <label className="flex h-9 items-center gap-2 px-1 text-[13px] text-ink">
              <input type="checkbox" className="size-4 accent-navy" checked={filters.showArchived} onChange={(e) => set('showArchived', e.target.checked)} />
              Show archived
            </label>
            {filterCount ? (
              <Button variant="link" size="sm" onClick={() => setFilters(emptyFilters)}>
                Clear filters
              </Button>
            ) : null}
          </div>

          {rows.length === 0 ? (
            <div className="rounded border border-border bg-surface px-6 py-10 text-center text-sm text-muted">
              {filters.showArchived ? 'No archived projects match these filters.' : 'No projects match these filters.'}{' '}
              <Button variant="link" size="sm" onClick={() => setFilters(emptyFilters)}>
                Clear filters
              </Button>
            </div>
          ) : (
            <div className="relative overflow-x-auto rounded border border-border bg-surface">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {columns.map((c) => (
                      <th
                        key={c.label}
                        scope="col"
                        className={cn('px-3 py-2.5 first:pl-4', c.className)}
                        aria-sort={c.key && sort.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                      >
                        {c.key ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(c.key as SortKey)}
                            className="label-caps inline-flex items-center gap-1 rounded hover:text-ink"
                          >
                            {c.label}
                            {sort.key === c.key ? (
                              sort.dir === 'asc' ? (
                                <ArrowUp aria-hidden="true" strokeWidth={1.5} className="size-3" />
                              ) : (
                                <ArrowDown aria-hidden="true" strokeWidth={1.5} className="size-3" />
                              )
                            ) : null}
                          </button>
                        ) : (
                          <span className="label-caps">{c.label}</span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <ProjectRow key={p.id} project={p} phases={phases} stale={stale.has(p.id)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      <ProjectFormDialog open={creating} onOpenChange={setCreating} />
    </>
  )
}

function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <Select
      aria-label={`Filter by ${label.toLowerCase()}`}
      size="sm"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      wrapperClassName="w-[calc(50%-5px)] sm:w-auto"
      className={cn('h-9 min-w-32', value ? 'border-navy font-semibold' : '')}
    >
      {children}
    </Select>
  )
}

// Memoised: filtering or sorting re-renders only rows whose data changed.
const ProjectRow = memo(function ProjectRow({ project: p, phases, stale }: { project: Project; phases: string[]; stale: boolean }) {
  const { data: people } = usePeople()
  const update = useUpdateProject()
  const save = (patch: ProjectPatch) => update.mutate({ id: p.id, patch })
  const saveDate = (key: 'start_date' | 'target_date', value: string) => {
    const next = { start_date: p.start_date, target_date: p.target_date, [key]: value || null }
    if (next.start_date && next.target_date && next.target_date < next.start_date) {
      toast.error('The target date must be on or after the start date.')
      return
    }
    save({ [key]: value || null })
  }
  const leadChoices = (people ?? []).filter((x) => x.status === 'active' || x.id === p.lead)
  const cell = 'px-3 py-2 align-middle'

  return (
    <tr className={cn('border-b border-border last:border-0 hover:bg-page/60', p.archived && 'text-muted')}>
      <td className={cn(cell, 'pl-4')}>
        <Link to={`/projects/${p.id}`} className="font-semibold text-ink hover:text-navy hover:underline">
          {p.name}
        </Link>
        {stale ? <StaleFlag className="ml-2 align-middle" /> : null}
        {p.client ? <div className="text-[13px] text-muted">{p.client}</div> : null}
        {p.archived ? <div className="label-caps mt-0.5">Archived</div> : null}
      </td>
      <td className={cell}>
        <Select size="sm" aria-label={`Phase for ${p.name}`} value={p.phase} onChange={(e) => save({ phase: e.target.value })} className="min-w-32">
          {phases.map((ph) => (
            <option key={ph}>{ph}</option>
          ))}
        </Select>
      </td>
      <td className={cell}>
        <Select
          size="sm"
          aria-label={`Health for ${p.name}`}
          value={p.health}
          onChange={(e) => save({ health: e.target.value as Health })}
          className={cn('min-w-28 font-semibold', healthStyles[p.health].text)}
        >
          {HEALTH_OPTIONS.map((h) => (
            <option key={h.value} value={h.value}>
              {h.label}
            </option>
          ))}
        </Select>
      </td>
      <td className={cell}>
        <Select size="sm" aria-label={`Lead for ${p.name}`} value={p.lead ?? ''} onChange={(e) => save({ lead: e.target.value || null })} className="min-w-32">
          <option value="">No lead</option>
          {p.lead && people && !people.some((x) => x.id === p.lead) ? <option value={p.lead}>Former user</option> : null}
          {leadChoices.map((x) => (
            <option key={x.id} value={x.id}>
              {x.display_name || x.email}
            </option>
          ))}
        </Select>
      </td>
      <td className={cell}>
        <DateCell label={`Start date for ${p.name}`} value={p.start_date} onChange={(v) => saveDate('start_date', v)} />
      </td>
      <td className={cell}>
        <DateCell label={`Target date for ${p.name}`} value={p.target_date} onChange={(v) => saveDate('target_date', v)} />
      </td>
      <td className={cn(cell, 'pr-4')}>
        <div className="flex flex-wrap gap-1">
          {p.tags.map((t) => (
            <span key={t} className="rounded-sm border border-border px-1.5 py-px text-[12px] text-muted">
              {t}
            </span>
          ))}
        </div>
      </td>
    </tr>
  )
})

function DateCell({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string) => void }) {
  return (
    <input
      type="date"
      aria-label={label}
      value={value ?? ''}
      onChange={(e) => {
        // Only save complete dates (or a cleared field).
        if (e.target.value === '' || /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) onChange(e.target.value)
      }}
      className="h-8 w-[136px] rounded border border-border bg-surface px-2 text-[13px] text-ink focus-visible:border-navy"
    />
  )
}
