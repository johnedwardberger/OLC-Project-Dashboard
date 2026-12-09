import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { HealthBadge } from '@/components/HealthBadge'
import { HealthStrip } from '@/components/HealthStrip'
import { ChevronDown, ChevronRight, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { formatDate } from '@/lib/format'
import { healthLabel, healthStyles } from '@/lib/health'
import { useStoredSet } from '@/lib/useStoredState'
import { groupBySector } from '@/features/projects/list-logic'
import { cn } from '@/lib/utils'
import { personName, usePeople, type Person } from '@/features/people/usePeople'
import type { Milestone, Project, StatusUpdate } from '@/features/projects/types'
import { isTaskOverdue } from '@/features/tasks/logic'
import type { Task } from '@/features/tasks/types'
import { healthStrip, isStale, latestUpdates, nextMilestone, slippedMilestones } from '../logic'
import { Widget } from './Widget'
import { risksApi } from '@/features/tools/hooks'
import { isHighOpenRisk } from '@/features/tools/risks/logic'

interface Props {
  projects: Project[]
  tasks: Task[]
  milestones: Milestone[]
  updates: StatusUpdate[]
  staleDays: number
  completePhase?: string
}

const severity = { off_track: 0, at_risk: 1, on_track: 2 }

interface Card {
  project: Project
  strip: ReturnType<typeof healthStrip>
  latest: StatusUpdate | undefined
  next: Milestone | null | undefined
  slipped: number
  overdue: number
  stale: boolean
  highRisks: number
}

export function ProjectCards({ projects, tasks, milestones, updates, staleDays, completePhase }: Props) {
  const { data: people } = usePeople()
  // Open high-score risks, counted only where the Risks tool is on.
  const { data: risks } = risksApi.useList(null)
  const cards = useMemo((): Card[] => {
    const last = latestUpdates(updates)
    return projects
      .filter((p) => !p.archived)
      .sort((a, b) => severity[a.health] - severity[b.health] || a.name.localeCompare(b.name))
      .map((p) => {
        const ms = milestones.filter((m) => m.project_id === p.id)
        const latest = last.get(p.id)
        return {
          project: p,
          strip: healthStrip(updates.filter((u) => u.project_id === p.id)),
          latest,
          next: nextMilestone(ms),
          slipped: slippedMilestones(ms).length,
          overdue: tasks.filter((t) => t.project_id === p.id && isTaskOverdue(t)).length,
          stale: isStale(p, latest?.created_at, staleDays, new Date(), completePhase),
          highRisks: p.enabled_tools.includes('risks') ? (risks ?? []).filter((r) => r.project_id === p.id && isHighOpenRisk(r)).length : 0,
        }
      })
  }, [projects, tasks, milestones, updates, staleDays, completePhase, risks])

  const [query, setQuery] = useState('')
  const q = useDeferredValue(query).trim().toLowerCase()
  // Sectors start closed; the ones you open are remembered.
  const [openSectors, setOpenSector] = useStoredSet(OPEN_KEY)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const toggleDetails = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const shown = q ? cards.filter((c) => `${c.project.name} ${c.project.sector} ${c.project.client} ${c.project.phase}`.toLowerCase().includes(q)) : cards
  const hasSectors = cards.some((c) => c.project.sector)
  const groups = useMemo(() => {
    const byId = new Map(shown.map((c) => [c.project.id, c]))
    return groupBySector(shown.map((c) => c.project)).map((g) => ({ sector: g.sector, cards: g.projects.map((p) => byId.get(p.id)!) }))
  }, [shown])

  const row = (c: Card) => <ProjectRow key={c.project.id} card={c} people={people} open={expanded.has(c.project.id)} onToggle={() => toggleDetails(c.project.id)} />

  return (
    <Widget
      id="w-projects"
      title="Projects"
      action={
        <Link to="/projects" className="text-[13px] font-semibold text-navy hover:underline">
          All projects
        </Link>
      }
    >
      {cards.length > 6 ? (
        <div className="relative mb-3">
          <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            aria-label="Find a project"
            placeholder="Find a project"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 pl-8 text-sm"
          />
        </div>
      ) : null}
      {shown.length === 0 ? (
        <p className="rounded border border-border bg-surface px-4 py-6 text-center text-sm text-muted">No projects match “{query.trim()}”.</p>
      ) : hasSectors ? (
        <div className="flex flex-col gap-2.5">
          {groups.map((g) => {
            const key = g.sector.toLowerCase()
            const open = q !== '' || openSectors.has(key)
            return (
              <section key={key || '(none)'} className="rounded border border-border bg-surface">
                <SectorHeader sector={g.sector} cards={g.cards} open={open} canCollapse={q === ''} onToggle={() => setOpenSector(key, !open)} />
                {open ? <ul className="border-t border-border">{g.cards.map(row)}</ul> : null}
              </section>
            )
          })}
        </div>
      ) : (
        <ul className="rounded border border-border bg-surface">{shown.map(row)}</ul>
      )}
    </Widget>
  )
}

const OPEN_KEY = 'olc.dashboard.openSectors'
const dotFill = { on_track: 'bg-strip-green', at_risk: 'bg-strip-amber', off_track: 'bg-strip-red' } as const

function healthTally(cards: Card[]): string {
  const off = cards.filter((c) => c.project.health === 'off_track').length
  const risk = cards.filter((c) => c.project.health === 'at_risk').length
  if (!off && !risk) return 'All on track'
  return [off ? `${off} off track` : '', risk ? `${risk} at risk` : ''].filter(Boolean).join(' · ')
}

function SectorHeader({ sector, cards, open, canCollapse, onToggle }: { sector: string; cards: Card[]; open: boolean; canCollapse: boolean; onToggle: () => void }) {
  const Icon = open ? ChevronDown : ChevronRight
  const off = cards.some((c) => c.project.health === 'off_track')
  const risk = cards.some((c) => c.project.health === 'at_risk')
  return (
    <h3>
      <button
        type="button"
        onClick={onToggle}
        disabled={!canCollapse}
        aria-expanded={open}
        className="flex w-full flex-col gap-1.5 px-3 py-2.5 text-left sm:flex-row sm:items-center sm:gap-3 hover:bg-page/60 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <span className="flex items-baseline gap-3">
          <Icon aria-hidden="true" strokeWidth={1.75} className={cn('size-4 shrink-0 self-center text-muted', !canCollapse && 'invisible')} />
          <span className={cn('min-w-0 font-semibold', sector ? 'text-ink' : 'text-muted italic')}>{sector || 'No sector'}</span>
          <span className="font-sans text-[13px] text-muted tabular-nums">{cards.length}</span>
        </span>
        {/* One dot per project, worst first, and the tally: the sector's health at a glance, even when closed.
            On phones this is a second line starting under the sector name, so the dots line up on every card;
            wider screens keep it on the same line as the name. */}
        <span className="flex items-center gap-3 pl-7 sm:flex-1 sm:pl-0">
          <span aria-hidden="true" className="flex flex-wrap gap-1">
            {cards.map((c) => (
              <span key={c.project.id} title={`${c.project.name}: ${healthLabel(c.project.health)}`} className={cn('size-2.5 rounded-full', dotFill[c.project.health])} />
            ))}
          </span>
          <span className={cn('ml-auto shrink-0 font-sans text-[13px] font-semibold', off ? healthStyles.off_track.text : risk ? healthStyles.at_risk.text : 'font-normal text-muted')}>
            {healthTally(cards)}
          </span>
        </span>
      </button>
    </h3>
  )
}

function ProjectRow({ card, people, open, onToggle }: { card: Card; people: Person[] | undefined; open: boolean; onToggle: () => void }) {
  const { project: p, strip, latest, next } = card
  const Icon = open ? ChevronDown : ChevronRight
  const detailsId = `project-details-${p.id}`
  return (
    <li className="border-b border-border last:border-0">
      <div className="flex items-center gap-2.5 px-3 py-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={detailsId}
          aria-label={`${open ? 'Hide' : 'Show'} details for ${p.name}`}
          className="grid size-6 shrink-0 place-items-center rounded text-muted hover:bg-page hover:text-ink"
        >
          <Icon aria-hidden="true" strokeWidth={1.75} className="size-4" />
        </button>
        <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', dotFill[p.health])} />
        <div className="min-w-0 flex-1">
          <Link to={`/projects/${p.id}`} className="font-semibold text-ink hover:text-navy hover:underline">
            {p.name}
          </Link>
          <span className="ml-2 hidden text-[13px] text-muted sm:inline">
            {p.phase}
            {p.lead ? ` · ${personName(people, p.lead)}` : ''}
          </span>
        </div>
        <Flags card={card} className="hidden justify-end sm:flex" />
        <HealthStrip cells={strip} className="hidden w-28 shrink-0 md:flex" />
        <HealthBadge health={p.health} className="w-[84px] shrink-0 justify-center" />
      </div>
      {open ? (
        <div id={detailsId} className="flex flex-col gap-3 border-t border-border bg-page/40 px-3 py-3 pl-[46px] text-[13px]">
          <Flags card={card} className="flex sm:hidden" />
          <div>
            <p className="label-caps mb-1">Health, last 12 weeks</p>
            <HealthStrip cells={strip} />
          </div>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <div>
              <dt className="label-caps">Phase and lead</dt>
              <dd className="text-ink">
                {p.phase} · {p.lead ? personName(people, p.lead) : 'No lead'}
              </dd>
            </div>
            <div>
              <dt className="label-caps">Target</dt>
              <dd className="text-ink">{p.target_date ? formatDate(p.target_date) : <span className="text-muted">None</span>}</dd>
            </div>
            <div>
              <dt className="label-caps">Next milestone</dt>
              <dd className="text-ink">{next ? `${next.name}, ${formatDate(next.date)}` : <span className="text-muted">None</span>}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="label-caps">Latest update</dt>
              <dd>
                {latest ? (
                  <>
                    <span className="text-muted">{formatDate(latest.created_at)}: </span>
                    <span className="text-ink">{latest.body}</span>
                  </>
                ) : (
                  <span className="text-muted">No updates yet</span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}
    </li>
  )
}

/** Stale, slipped, overdue and high-risk flags; nothing when there are none. */
function Flags({ card: { stale, slipped, overdue, highRisks }, className }: { card: Card; className?: string }) {
  if (!stale && !slipped && !overdue && !highRisks) return null
  return (
    <ul className={cn('flex-wrap gap-1', className)} aria-label="Flags">
      {stale ? <Flag tone="amber">Stale</Flag> : null}
      {slipped ? <Flag tone="amber">{slipped === 1 ? 'Slipped' : `${slipped} slipped`}</Flag> : null}
      {overdue ? <Flag tone="red">{overdue} overdue</Flag> : null}
      {highRisks ? <Flag tone="red">{highRisks === 1 ? '1 high risk' : `${highRisks} high risks`}</Flag> : null}
    </ul>
  )
}

function Flag({ tone, children }: { tone: 'amber' | 'red'; children: React.ReactNode }) {
  return (
    <li
      className={cn(
        'rounded-sm border px-1.5 py-px text-[12px] font-semibold',
        tone === 'red' ? 'border-off-track/30 text-off-track' : 'border-at-risk/30 text-at-risk',
      )}
    >
      {children}
    </li>
  )
}
