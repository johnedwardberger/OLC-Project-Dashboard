import type { Health } from '@/lib/health'
import type { Project } from './types'

export interface ProjectFilters {
  search: string
  phase: string
  health: '' | Health
  /** '' = anyone, 'none' = no lead, otherwise a person id */
  lead: string
  tag: string
  showArchived: boolean
}

export const emptyFilters: ProjectFilters = { search: '', phase: '', health: '', lead: '', tag: '', showArchived: false }

export function filterProjects(projects: Project[], f: ProjectFilters): Project[] {
  const q = f.search.trim().toLowerCase()
  return projects.filter((p) => {
    if (p.archived !== f.showArchived) return false
    if (f.phase && p.phase !== f.phase) return false
    if (f.health && p.health !== f.health) return false
    if (f.lead === 'none' ? p.lead !== null : f.lead && p.lead !== f.lead) return false
    if (f.tag && !p.tags.some((t) => t.toLowerCase() === f.tag.toLowerCase())) return false
    if (q && !`${p.name} ${p.client} ${p.tags.join(' ')}`.toLowerCase().includes(q)) return false
    return true
  })
}

export function activeFilterCount(f: ProjectFilters): number {
  return [f.search.trim(), f.phase, f.health, f.lead, f.tag, f.showArchived ? 'x' : ''].filter(Boolean).length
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
