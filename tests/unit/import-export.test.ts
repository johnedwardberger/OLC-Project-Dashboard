import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  autoMap,
  dataRows,
  headersOf,
  mappingProblems,
  parseDateCell,
  prepareProjects,
  prepareTasks,
  PROJECT_FIELDS,
  splitTags,
  TASK_FIELDS,
  type Grid,
} from '@/features/import/logic'
import { readSpreadsheet } from '@/features/import/readFile'
import { csvField, toCsv } from '@/lib/csv'
import { exportFileName, projectsCsv } from '@/features/export/csvExports'
import type { Person } from '@/features/people/usePeople'
import type { Project } from '@/features/projects/types'

const people: Person[] = [
  { id: 'u1', display_name: 'John Berger', email: 'john@example.org', status: 'active', avatar_initials: null },
  { id: 'u2', display_name: 'Pat Morgan', email: 'pat@example.org', status: 'active', avatar_initials: null },
]
const phases = ['Planning', 'Design', 'In progress', 'Review', 'Complete']

describe('column matching', () => {
  it('matches familiar headers and uses each field once', () => {
    const m = autoMap(['Project name', 'Client', 'Stage', 'RAG', 'Owner', 'Start', 'Deadline', 'Labels', 'Notes', 'Name'], PROJECT_FIELDS)
    expect(m).toEqual(['name', 'client', 'phase', 'health', 'lead', 'start_date', 'target_date', 'tags', 'description', null])
  })

  it('reports a missing required field and duplicates', () => {
    expect(mappingProblems(['client', null], PROJECT_FIELDS)).toEqual(['Choose the column that holds the name.'])
    expect(mappingProblems(['title', 'due_date', 'due_date'], TASK_FIELDS)).toEqual(['Due date is chosen for more than one column.'])
  })

  it('splits tags and drops repeats', () => {
    expect(splitTags('web; Web, ops | ')).toEqual(['web', 'ops'])
  })

  it('names blank headers and drops empty rows', () => {
    const grid: Grid = [['Name', null], ['A', 1], [null, ''], ['B', 2]]
    expect(headersOf(grid)).toEqual(['Name', 'Column 2'])
    expect(dataRows(grid)).toHaveLength(2)
  })
})

describe('sectors', () => {
  it('matches a mission-theme sheet: theme to sector, initiative to name, primary contact to lead', () => {
    const m = autoMap(['Main Mission Theme', 'Initiative', 'Primary Contact', 'Secondary Contact', 'Action Items', 'Owner', 'Activity Log'], PROJECT_FIELDS)
    expect(m).toEqual(['sector', 'name', 'lead', null, null, null, null])
  })

  it('treats a row with only a sector as a heading for the projects under it', () => {
    const grid: Grid = [
      ['Main Mission Theme', 'Initiative', 'Primary Contact'],
      ['Liberty, Civics and Private Enterprise', null, null],
      [null, 'PAIR', 'Pat Morgan'],
      [null, 'FIRE', null],
      ['International Partnerships', null, null],
      [null, 'India', null],
      ['Board', 'December Board Mtg', null],
      [null, 'Cambridge', null],
    ]
    const rows = prepareProjects(dataRows(grid), autoMap(headersOf(grid), PROJECT_FIELDS), { people, phases, defaultPhase: 'Planning' })
    expect(rows.map((r) => [r.record?.name, r.record?.sector])).toEqual([
      ['PAIR', 'Liberty, Civics and Private Enterprise'],
      ['FIRE', 'Liberty, Civics and Private Enterprise'],
      ['India', 'International Partnerships'],
      ['December Board Mtg', 'Board'],
      ['Cambridge', 'International Partnerships'],
    ])
    expect(rows[0]!.record?.lead).toBe('u2')
    expect(rows.every((r) => r.issues.length === 0)).toBe(true)
  })
})

describe('date cells', () => {
  it('reads the common formats', () => {
    expect(parseDateCell('2027-01-04')).toBe('2027-01-04')
    expect(parseDateCell('1/4/2027')).toBe('2027-01-04')
    expect(parseDateCell('1/4/27')).toBe('2027-01-04')
    expect(parseDateCell('Jan 4, 2027')).toBe('2027-01-04')
    expect(parseDateCell('2027-01-04T15:00:00Z')).toBe('2027-01-04')
    expect(parseDateCell(new Date(Date.UTC(2027, 0, 4)))).toBe('2027-01-04')
    expect(parseDateCell(46391)).toBe('2027-01-04') // Excel serial
  })
  it('gives null for empty and undefined for nonsense', () => {
    expect(parseDateCell('')).toBeNull()
    expect(parseDateCell(null)).toBeNull()
    expect(parseDateCell('not sure')).toBeUndefined()
    expect(parseDateCell('13/45/2027')).toBeUndefined()
  })
})

describe('preparing project rows', () => {
  const mapping = ['name', 'phase', 'health', 'lead', 'start_date', 'target_date', 'tags']
  const prep = (row: (string | null)[]) => prepareProjects([row], mapping, { people, phases, defaultPhase: 'Planning' })[0]!

  it('builds a record and matches values loosely', () => {
    const r = prep(['Portal', 'design', 'Amber', 'john@example.org', '1/4/2027', '2027-04-30', 'web; Web, ops'])
    expect(r.issues).toEqual([])
    expect(r.record).toMatchObject({ name: 'Portal', phase: 'Design', health: 'at_risk', lead: 'u1', start_date: '2027-01-04', target_date: '2027-04-30', tags: ['web', 'ops'] })
    expect(r.line).toBe(2)
  })

  it('falls back with a warning for unknown values', () => {
    const r = prep(['Gala', 'Drafting', 'purple', 'Nobody', 'soon', '', ''])
    expect(r.record).toMatchObject({ phase: 'Planning', health: 'on_track', lead: null, start_date: null })
    expect(r.issues.map((i) => [i.field, i.level])).toEqual([
      ['phase', 'warning'],
      ['health', 'warning'],
      ['lead', 'warning'],
      ['start_date', 'warning'],
    ])
  })

  it('skips rows without a name or with dates out of order', () => {
    expect(prep(['', 'Design', '', '', '', '', '']).record).toBeNull()
    const r = prep(['Grant', '', '', '', '3/1/2027', '2/15/2027', ''])
    expect(r.record).toBeNull()
    expect(r.issues[0]).toMatchObject({ field: 'target_date', level: 'error' })
  })
})

describe('preparing task rows', () => {
  it('maps status and priority words', () => {
    const rows = prepareTasks(
      [
        ['Book venue', 'In progress', 'urgent', 'john berger', '1/15/2027'],
        ['Send invites', 'Not started', '', '', ''],
        ['Order food', 'Waiting', 'whenever', 'Unknown', ''],
      ],
      ['title', 'status', 'priority', 'assignee', 'due_date'],
      { people, projectId: 'p1' },
    )
    expect(rows[0]!.record).toMatchObject({ project_id: 'p1', status: 'doing', priority: 'high', assignee: 'u1', due_date: '2027-01-15' })
    expect(rows[1]!.record).toMatchObject({ status: 'todo', priority: 'med', assignee: null })
    expect(rows[2]!.record).toMatchObject({ status: 'blocked', priority: 'med', assignee: null })
    expect(rows[2]!.issues.map((i) => i.field)).toEqual(['priority', 'assignee'])
  })
})

describe('reading files', () => {
  const fixture = (name: string, type: string) => new File([readFileSync(resolve(__dirname, '../fixtures', name))], name, { type })

  it('reads every sheet of an .xlsx file, with real dates', async () => {
    const sheets = await readSpreadsheet(fixture('sample-projects.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))
    expect(sheets.map((s) => s.name)).toEqual(['Projects', 'Notes'])
    const grid = sheets[0]!.grid
    expect(headersOf(grid)[0]).toBe('Project name')
    expect(dataRows(grid)).toHaveLength(5)
    expect(parseDateCell(grid[1]![5])).toBe('2027-01-04')
  })

  it('reads a CSV with quotes', async () => {
    const [sheet] = await readSpreadsheet(fixture('sample-tasks.csv', 'text/csv'))
    expect(sheet!.grid[3]![5]).toBe('Menu "A" or "B"')
  })

  it('explains that .xls needs saving as .xlsx', async () => {
    await expect(readSpreadsheet(new File(['x'], 'old.xls'))).rejects.toThrow(/save it as|Save As/i)
  })
})

describe('CSV export', () => {
  it('quotes and defuses formulas', () => {
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(csvField(-5)).toBe('-5')
    expect(csvField(null)).toBe('')
    expect(toCsv(['A', 'B'], [[1, 'x\ny']])).toBe('A,B\r\n1,"x\ny"')
  })

  it('exports projects with the same headers the import understands', () => {
    const csv = projectsCsv(
      [{ name: 'Portal', sector: 'Outreach', client: '', phase: 'Design', health: 'at_risk', lead: 'u2', start_date: '2027-01-04', target_date: null, tags: ['web', 'ops'], archived: false, description: '' } as unknown as Project],
      people,
    )
    const [head, row] = csv.split('\r\n')
    expect(autoMap(head!.split(','), PROJECT_FIELDS).filter(Boolean)).toHaveLength(10)
    expect(row).toBe('Portal,Outreach,,Design,At risk,Pat Morgan,2027-01-04,,"web, ops",No,')
    expect(exportFileName('Website redesign tasks', new Date(2026, 11, 9))).toBe('website-redesign-tasks-2026-12-09.csv')
  })
})
