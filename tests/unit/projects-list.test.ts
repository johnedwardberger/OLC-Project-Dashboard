import { describe, expect, it } from 'vitest'
import { activeFilterCount, allSectors, allTags, emptyFilters, filterProjects, groupBySector, NO_SECTOR, sortProjects } from '@/features/projects/list-logic'
import type { Project } from '@/features/projects/types'
import { parseTags } from '@/lib/tags'

function project(p: Partial<Project> & { name: string }): Project {
  return {
    id: p.name,
    description: '',
    client: '',
    sector: '',
    lead: null,
    phase: 'Planning',
    health: 'on_track',
    start_date: null,
    target_date: null,
    tags: [],
    archived: false,
    enabled_tools: [],
    created_at: '',
    updated_at: '',
    created_by: null,
    ...p,
  }
}

const projects = [
  project({ name: 'Website', phase: 'Design', health: 'at_risk', lead: 'u1', target_date: '2027-03-01', tags: ['Web'] }),
  project({ name: 'Audit', phase: 'Planning', health: 'off_track', lead: 'u2', target_date: '2027-01-15', client: 'Acme' }),
  project({ name: 'Brochure', phase: 'Review', lead: null, tags: ['print', 'web'] }),
  project({ name: 'Old site', archived: true }),
]

describe('project filters', () => {
  it('hides archived projects unless asked', () => {
    expect(filterProjects(projects, emptyFilters).map((p) => p.name)).toEqual(['Website', 'Audit', 'Brochure'])
    expect(filterProjects(projects, { ...emptyFilters, showArchived: true }).map((p) => p.name)).toEqual(['Old site'])
  })

  it('filters by phase, health, lead, tag and text', () => {
    expect(filterProjects(projects, { ...emptyFilters, phase: 'Design' })).toHaveLength(1)
    expect(filterProjects(projects, { ...emptyFilters, health: 'off_track' })[0]?.name).toBe('Audit')
    expect(filterProjects(projects, { ...emptyFilters, lead: 'none' })[0]?.name).toBe('Brochure')
    expect(filterProjects(projects, { ...emptyFilters, lead: 'u1' })[0]?.name).toBe('Website')
    expect(filterProjects(projects, { ...emptyFilters, tag: 'web' }).map((p) => p.name)).toEqual(['Website', 'Brochure'])
    expect(filterProjects(projects, { ...emptyFilters, search: 'acme' })[0]?.name).toBe('Audit')
  })

  it('counts active filters', () => {
    expect(activeFilterCount(emptyFilters)).toBe(0)
    expect(activeFilterCount({ ...emptyFilters, phase: 'Design', search: '  ' })).toBe(1)
  })
})

describe('project sorting', () => {
  const ctx = { phaseOrder: ['Planning', 'Design', 'In progress', 'Review', 'Complete'], leadName: (id: string | null) => (id === 'u1' ? 'Zoe' : 'Adam') }
  const live = filterProjects(projects, emptyFilters)

  it('sorts phases in workflow order, not alphabetically', () => {
    expect(sortProjects(live, { key: 'phase', dir: 'asc' }, ctx).map((p) => p.phase)).toEqual(['Planning', 'Design', 'Review'])
  })

  it('puts empty values last in both directions', () => {
    expect(sortProjects(live, { key: 'target_date', dir: 'asc' }, ctx).map((p) => p.name)).toEqual(['Audit', 'Website', 'Brochure'])
    expect(sortProjects(live, { key: 'target_date', dir: 'desc' }, ctx).map((p) => p.name)).toEqual(['Website', 'Audit', 'Brochure'])
    expect(sortProjects(live, { key: 'lead', dir: 'asc' }, ctx).map((p) => p.name)).toEqual(['Audit', 'Website', 'Brochure'])
  })

  it('sorts health from on track to off track', () => {
    expect(sortProjects(live, { key: 'health', dir: 'asc' }, ctx).map((p) => p.health)).toEqual(['on_track', 'at_risk', 'off_track'])
  })
})

describe('tags', () => {
  it('parses a comma list without blanks or duplicates', () => {
    expect(parseTags(' web, Client A ,, WEB,  print  ')).toEqual(['web', 'Client A', 'print'])
  })

  it('collects every tag once', () => {
    expect(allTags(projects)).toEqual(['print', 'Web'])
  })
})

describe('sectors', () => {
  const list = [
    project({ name: 'India', sector: 'International Partnerships' }),
    project({ name: 'Bills', sector: '' }),
    project({ name: 'PAIR', sector: 'Liberty, Civics' }),
    project({ name: 'Cambridge', sector: 'international partnerships' }),
  ]

  it('lists each sector once, A to Z', () => {
    expect(allSectors(list)).toEqual(['International Partnerships', 'Liberty, Civics'])
  })

  it('groups in sector order, keeps row order inside a group, and puts No sector last', () => {
    expect(groupBySector(list).map((g) => [g.sector, g.projects.map((p) => p.name)])).toEqual([
      ['International Partnerships', ['India', 'Cambridge']],
      ['Liberty, Civics', ['PAIR']],
      ['', ['Bills']],
    ])
  })

  it('filters by a sector, ignoring case, or by no sector', () => {
    expect(filterProjects(list, { ...emptyFilters, sector: 'INTERNATIONAL partnerships' }).map((p) => p.name)).toEqual(['India', 'Cambridge'])
    expect(filterProjects(list, { ...emptyFilters, sector: NO_SECTOR }).map((p) => p.name)).toEqual(['Bills'])
    expect(filterProjects(list, { ...emptyFilters, search: 'liberty' }).map((p) => p.name)).toEqual(['PAIR'])
    expect(activeFilterCount({ ...emptyFilters, sector: NO_SECTOR })).toBe(1)
  })
})
