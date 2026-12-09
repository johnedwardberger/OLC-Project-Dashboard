import { memo, useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Download, FolderKanban, Layers, Plus, Search, Upload, X } from 'lucide-react'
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
import {
  activeFilterCount,
  allSectors,
  allTags,
  emptyFilters,
  filterProjects,
  groupBySector,
  NO_SECTOR,
  sortProjects,
  type ProjectFilters,
  type SectorGroup,
  type Sort,
  type SortKey,
} from './list-logic'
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
  const [grouped, setGrouped] = useStoredFlag(GROUP_KEY, true)
  const [collapsed, setCollapsed] = useCollapsedSectors()
  const [hintDismissed, setHintDismissed] = useStoredFlag(HINT_KEY, false)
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
  // Sector chips count the projects that pass every filter except the sector one.
  const sectorCounts = useMemo(() => {
    const base = filterProjects(projects ?? [], { ...deferredFilters, sector: '' })
    const counts = new Map<string, number>()
    for (const p of base) counts.set(p.sector.toLowerCase(), (counts.get(p.sector.toLowerCase()) ?? 0) + 1)
    return { total: base.length, counts }
  }, [projects, deferredFilters])
  const sectors = useMemo(() => allSectors((projects ?? []).filter((p) => p.archived === filters.showArchived)), [projects, filters.showArchived])
  const hasUnsectored = (sectorCounts.counts.get('') ?? 0) > 0
  // With no sectors at all there is nothing to group by.
  const groups = useMemo(() => (grouped && sectors.length ? groupBySector(rows) : null), [grouped, sectors.length, rows])
  // While searching, show every match rather than hiding some in collapsed sectors.
  const searching = deferredFilters.search.trim() !== ''
  const isOpen = (g: SectorGroup) => searching || !collapsed.has(g.sector.toLowerCase())
  const toggleGroup = (g: SectorGroup) => setCollapsed(g.sector.toLowerCase(), isOpen(g))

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
                placeholder="Search projects"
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

          {sectors.length ? (
            <nav aria-label="Sectors" className="-mt-1 flex flex-wrap items-center gap-1.5">
              <SectorChip label="All sectors" count={sectorCounts.total} active={filters.sector === ''} onClick={() => set('sector', '')} />
              {sectors.map((name) => (
                <SectorChip
                  key={name}
                  label={name}
                  count={sectorCounts.counts.get(name.toLowerCase()) ?? 0}
                  active={filters.sector.toLowerCase() === name.toLowerCase()}
                  onClick={() => set('sector', filters.sector.toLowerCase() === name.toLowerCase() ? '' : name)}
                />
              ))}
              {hasUnsectored ? (
                <SectorChip
                  label="No sector"
                  count={sectorCounts.counts.get('') ?? 0}
                  active={filters.sector === NO_SECTOR}
                  onClick={() => set('sector', filters.sector === NO_SECTOR ? '' : NO_SECTOR)}
                />
              ) : null}
              <span className="ml-auto flex items-center gap-3">
                {grouped && groups && groups.length > 1 && !searching ? (
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => {
                      const anyOpen = groups.some(isOpen)
                      for (const g of groups) setCollapsed(g.sector.toLowerCase(), anyOpen)
                    }}
                  >
                    {groups.some(isOpen) ? 'Collapse all' : 'Expand all'}
                  </Button>
                ) : null}
                <label className="flex items-center gap-2 text-[13px] text-ink">
                  <input type="checkbox" className="size-4 accent-navy" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} />
                  Group by sector
                </label>
              </span>
            </nav>
          ) : !hintDismissed && !(projects ?? []).some((p) => p.sector) ? (
            <SectorHint onDismiss={() => setHintDismissed(true)} />
          ) : null}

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
                {groups ? (
                  groups.map((g) => {
                    const open = isOpen(g)
                    return (
                      <tbody key={g.sector.toLowerCase() || NO_SECTOR}>
                        <SectorHeaderRow group={g} open={open} canCollapse={!searching} onToggle={() => toggleGroup(g)} />
                        {open
                          ? g.projects.map((p) => <ProjectRow key={p.id} project={p} phases={phases} stale={stale.has(p.id)} nested />)
                          : null}
                      </tbody>
                    )
                  })
                ) : (
                  <tbody>
                    {rows.map((p) => (
                      <ProjectRow key={p.id} project={p} phases={phases} stale={stale.has(p.id)} showSector />
                    ))}
                  </tbody>
                )}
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
const ProjectRow = memo(function ProjectRow({
  project: p,
  phases,
  stale,
  nested = false,
  showSector = false,
}: {
  project: Project
  phases: string[]
  stale: boolean
  /** Indent under a sector heading. */
  nested?: boolean
  /** Show the sector under the name (when the table isn't grouped). */
  showSector?: boolean
}) {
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
      <td className={cn(cell, nested ? 'pl-10' : 'pl-4')}>
        <Link to={`/projects/${p.id}`} className="font-semibold text-ink hover:text-navy hover:underline">
          {p.name}
        </Link>
        {stale ? <StaleFlag className="ml-2 align-middle" /> : null}
        {p.client || (showSector && p.sector) ? (
          <div className="text-[13px] text-muted">{[showSector ? p.sector : '', p.client].filter(Boolean).join(' · ')}</div>
        ) : null}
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

const GROUP_KEY = 'olc.projects.groupBySector'
const COLLAPSED_KEY = 'olc.projects.collapsedSectors'
const HINT_KEY = 'olc.projects.sectorHintDismissed'

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Private browsing or storage full: the choice just isn't remembered.
  }
}

/** A yes/no choice remembered in this browser. */
function useStoredFlag(key: string, fallback: boolean): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(() => {
    const v = readStorage(key)
    return v === null ? fallback : v === '1'
  })
  return [
    value,
    (v: boolean) => {
      setValue(v)
      writeStorage(key, v ? '1' : '0')
    },
  ]
}

/** Which sectors (lower-cased; '' for "No sector") are collapsed, remembered in this browser. */
function useCollapsedSectors(): [Set<string>, (sector: string, collapse: boolean) => void] {
  const [set, setSet] = useState<Set<string>>(() => {
    try {
      const v: unknown = JSON.parse(readStorage(COLLAPSED_KEY) ?? '[]')
      return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
    } catch {
      return new Set()
    }
  })
  const update = (sector: string, collapse: boolean) =>
    setSet((prev) => {
      if (prev.has(sector) === collapse) return prev
      const next = new Set(prev)
      if (collapse) next.add(sector)
      else next.delete(sector)
      writeStorage(COLLAPSED_KEY, JSON.stringify([...next]))
      return next
    })
  return [set, update]
}

function SectorChip({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[13px]',
        active ? 'border-navy bg-navy text-white' : 'border-border bg-surface text-ink hover:border-navy',
      )}
    >
      {label}
      <span className={cn('tabular-nums', active ? 'text-white/80' : 'text-muted')}>{count}</span>
    </button>
  )
}

function SectorHeaderRow({ group, open, canCollapse, onToggle }: { group: SectorGroup; open: boolean; canCollapse: boolean; onToggle: () => void }) {
  const name = group.sector || 'No sector'
  const n = group.projects.length
  const atRisk = group.projects.filter((p) => p.health === 'at_risk').length
  const offTrack = group.projects.filter((p) => p.health === 'off_track').length
  const Icon = open ? ChevronDown : ChevronRight
  return (
    <tr className="border-b border-border bg-page">
      <th scope="rowgroup" colSpan={columns.length} className="px-2 py-1.5 text-left font-normal">
        <button
          type="button"
          onClick={onToggle}
          disabled={!canCollapse}
          aria-expanded={open}
          className="inline-flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-surface disabled:cursor-default disabled:hover:bg-transparent"
        >
          <Icon aria-hidden="true" strokeWidth={1.75} className={cn('size-4 text-muted', !canCollapse && 'invisible')} />
          <span className={cn('font-semibold', group.sector ? 'text-ink' : 'text-muted italic')}>{name}</span>
          <span className="text-[13px] text-muted tabular-nums">
            {n} {n === 1 ? 'project' : 'projects'}
          </span>
          {offTrack ? <span className={cn('text-[13px] font-semibold', healthStyles.off_track.text)}>{offTrack} off track</span> : null}
          {atRisk ? <span className={cn('text-[13px] font-semibold', healthStyles.at_risk.text)}>{atRisk} at risk</span> : null}
        </button>
      </th>
    </tr>
  )
}

/** Shown until the first project gets a sector, so the grouping can be found. */
function SectorHint({ onDismiss }: { onDismiss: () => void }) {
  return (
    <p className="-mt-1 flex items-center gap-2 rounded border border-border bg-surface px-3 py-2 text-[13px] text-muted">
      <Layers aria-hidden="true" strokeWidth={1.5} className="size-4 shrink-0" />
      <span className="flex-1">
        <span className="font-semibold text-ink">Group projects by sector:</span> open a project, click Edit and give it a sector. Projects
        with the same sector are listed together here.
      </span>
      <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label="Dismiss the sector tip" title="Dismiss" onClick={onDismiss}>
        <X aria-hidden="true" strokeWidth={1.5} />
      </Button>
    </p>
  )
}
