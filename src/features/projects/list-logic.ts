import type { Health } from '@/lib/health'
import type { Project } from './types'

export interface ProjectFilters {
  search: string
  phase: string
  health: '' | Health
  /** '' = anyone, 'none' = no lead, otherwise a person id */
  lead: string
  tag: string
  /** '' = any sector, NO_SECTOR = projects without one, otherwise a sector name */
  sector: string
  showArchived: boolean
}

/** Filter value for projects that have no sector. Real sectors are trimmed, so none starts with a space. */
export const NO_SECTOR = ' none'

export const emptyFilters: ProjectFilters = { search: '', phase: '', health: '', lead: '', tag: '', sector: '', showArchived: false }

export function filterProjects(projects: Project[], f: ProjectFilters): Project[] {
  const q = f.search.trim().toLowerCase()
  return projects.filter((p) => {
    if (p.archived !== f.showArchived) return false
    if (f.phase && p.phase !== f.phase) return false
    if (f.health && p.health !== f.health) return false
    if (f.lead === 'none' ? p.lead !== null : f.lead && p.lead !== f.lead) return false
    if (f.sector && p.sector.toLowerCase() !== (f.sector === NO_SECTOR ? '' : f.sector.toLowerCase())) return false
    if (f.tag && !p.tags.some((t) => t.toLowerCase() === f.tag.toLowerCase())) return false
    if (q && !`${p.name} ${p.client} ${p.sector} ${p.tags.join(' ')}`.toLowerCase().includes(q)) return false
    return true
  })
}

export function activeFilterCount(f: ProjectFilters): number {
  return [f.search.trim(), f.phase, f.health, f.lead, f.tag, f.sector, f.showArchived ? 'x' : ''].filter(Boolean).length
}

export type SortKey = 'name' | 'phase' | 'health' | 'lead' | 'start_date' | 'target_date'
export interface Sort {
  key: SortKey
  dir: 'asc' | 'desc'
}

const healthRank: Record<Health, number> = { on_track: 0, at_risk: 1, off_track: 2 }

interface SortContext {
  phaseOrder: string[]
  leadName: (id: string | null) => string
}

/** Sorts a copy. Empty values always go last, whichever direction. */
export function sortProjects(projects: Project[], sort: Sort, ctx: SortContext): Project[] {
  const value = (p: Project): string | number | null => {
    switch (sort.key) {
      case 'name':
        return p.name.toLowerCase()
      case 'phase': {
        const i = ctx.phaseOrder.indexOf(p.phase)
        return i === -1 ? ctx.phaseOrder.length : i
      }
      case 'health':
        return healthRank[p.health]
      case 'lead':
        return p.lead ? ctx.leadName(p.lead).toLowerCase() : null
      case 'start_date':
        return p.start_date
      case 'target_date':
        return p.target_date
    }
  }
  const dir = sort.dir === 'asc' ? 1 : -1
  return [...projects].sort((a, b) => {
    const va = value(a)
    const vb = value(b)
    if (va === null && vb === null) return a.name.localeCompare(b.name)
    if (va === null) return 1
    if (vb === null) return -1
    if (va < vb) return -dir
    if (va > vb) return dir
    return a.name.localeCompare(b.name)
  })
}

export function allTags(projects: Project[]): string[] {
  const map = new Map<string, string>()
  for (const p of projects) for (const t of p.tags) if (!map.has(t.toLowerCase())) map.set(t.toLowerCase(), t)
  return [...map.values()].sort((a, b) => a.localeCompare(b))
}

/** Every sector in use, A to Z, ignoring case. */
export function allSectors(projects: Project[]): string[] {
  const map = new Map<string, string>()
  for (const p of projects) if (p.sector && !map.has(p.sector.toLowerCase())) map.set(p.sector.toLowerCase(), p.sector)
  return [...map.values()].sort((a, b) => a.localeCompare(b))
}

export interface SectorGroup {
  /** The sector name, or '' for projects with no sector. */
  sector: string
  projects: Project[]
}

/**
 * Split already-sorted projects into sector groups, keeping their order inside each group.
 * Groups run A to Z (sectors differing only in case are merged); "No sector" comes last.
 */
export function groupBySector(projects: Project[]): SectorGroup[] {
  const groups = new Map<string, SectorGroup>()
  for (const p of projects) {
    const key = p.sector.toLowerCase()
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { sector: p.sector, projects: [] }))
    g.projects.push(p)
  }
  return [...groups.values()].sort((a, b) => {
    if (!a.sector) return 1
    if (!b.sector) return -1
    return a.sector.localeCompare(b.sector)
  })
}
