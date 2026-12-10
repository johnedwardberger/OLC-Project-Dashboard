import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { headersOf, type Grid } from '@/features/import/logic'
import { readSpreadsheet } from '@/features/import/readFile'
import {
  checkContactMapping,
  contactSheetRows,
  guessContactMapping,
  importSummary,
  prepareContacts,
} from '@/features/tools/contacts/import-logic'

describe('guessContactMapping', () => {
  it('matches common and oddly named headers', () => {
    expect(
      guessContactMapping(['Full Name', 'E-mail Address', 'Job Title', 'Company / Org', 'Mobile #', 'Comments', 'Internal ID']),
    ).toEqual(['name', 'email', 'role', 'organization', 'phone', 'notes', null])
    expect(guessContactMapping(['Email', 'email address', 'Contact E-mail Addr'])).toEqual(['email', null, null])
    expect(guessContactMapping(['Organisation Name', 'Name'])).toEqual(['organization', 'name'])
    expect(guessContactMapping(['Telephone', 'Primary Contact Email'])).toEqual(['phone', 'email'])
  })

  it('never maps two columns to one field', () => {
    const m = guessContactMapping(['First Name', 'Last Name'])
    expect(m.filter((k) => k === 'name')).toHaveLength(1)
  })
})

describe('checkContactMapping', () => {
  const headers = ['A', 'B', 'C']
  it('reports fields used by more than one column', () => {
    const c = checkContactMapping(['email', 'email', 'name'], headers)
    expect(c.duplicates).toEqual([{ field: 'Email', columns: ['A', 'B'] }])
    expect(c.missing).toEqual([])
  })
  it('reports required fields with no column', () => {
    expect(checkContactMapping(['role', null, null], headers).missing).toEqual(['Name', 'Email'])
    expect(checkContactMapping(['name', 'email', null], headers)).toEqual({ duplicates: [], missing: [] })
  })
})

describe('contactSheetRows', () => {
  it('skips empty rows but keeps sheet row numbers', () => {
    const grid: Grid = [['Name'], ['Ann'], [null, '  '], [], ['Bo']]
    expect(contactSheetRows(grid).map((r) => r.line)).toEqual([2, 5])
  })
})

describe('prepareContacts', () => {
  const mapping = ['name', 'email', 'role']
  const row = (line: number, ...cells: (string | null)[]) => ({ line, cells })

  it('builds directory contacts from the mapped columns', () => {
    const [r] = prepareContacts([row(2, ' Ann Lee ', 'ann@x.example', 'PM')], mapping, [])
    expect(r!.status).toBe('ready')
    expect(r!.record).toEqual({ project_id: null, name: 'Ann Lee', email: 'ann@x.example', role: 'PM', organization: '', phone: '', notes: '' })
  })

  it('flags missing names, missing emails, bad emails and values that are too long', () => {
    const out = prepareContacts(
      [row(2, '', 'a@x.example'), row(3, 'Bo', ''), row(4, 'Cy', 'not-an-email'), row(5, 'Di', 'd@x.example', 'x'.repeat(201))],
      mapping,
      [],
    )
    expect(out.map((r) => r.status)).toEqual(['error', 'error', 'error', 'error'])
    expect(out[0]!.reasons).toEqual(['Name is missing.'])
    expect(out[1]!.reasons).toEqual(['Email is missing.'])
    expect(out[2]!.reasons[0]).toMatch(/isn't a valid email/)
    expect(out[3]!.reasons[0]).toMatch(/Role is longer than 200/)
    expect(out.every((r) => r.record === null)).toBe(true)
  })

  it('skips emails already in the directory, ignoring case', () => {
    const [r] = prepareContacts([row(2, 'Ann', 'ANN@x.example ')], mapping, ['ann@X.example'])
    expect(r!.status).toBe('duplicate')
    expect(r!.reasons[0]).toMatch(/already in the directory/)
  })

  it('skips an email that appears on an earlier imported row', () => {
    const out = prepareContacts([row(2, 'Ann', 'ann@x.example'), row(3, 'Ann L', 'Ann@x.example')], mapping, [])
    expect(out.map((r) => r.status)).toEqual(['ready', 'duplicate'])
    expect(out[1]!.reasons[0]).toMatch(/row 2/)
  })

  it('does not count an earlier row with errors as the original', () => {
    const out = prepareContacts([row(2, '', 'ann@x.example'), row(3, 'Ann', 'ann@x.example')], mapping, [])
    expect(out.map((r) => r.status)).toEqual(['error', 'ready'])
  })
})

describe('importSummary', () => {
  it('reads naturally', () => {
    expect(importSummary(12, 3, 1)).toBe('12 contacts imported, 3 skipped as duplicates, 1 skipped due to an error')
    expect(importSummary(1, 1, 0)).toBe('1 contact imported, 1 skipped as a duplicate, 0 skipped due to errors')
  })
})

describe('sample-contacts.xlsx', () => {
  it('reads, maps and dedupes the sample file end to end', async () => {
    const file = new File([readFileSync(resolve(__dirname, '../fixtures/sample-contacts.xlsx'))], 'sample-contacts.xlsx')
    const [sheet] = await readSpreadsheet(file)
    const headers = headersOf(sheet!.grid)
    const mapping = guessContactMapping(headers)
    expect(checkContactMapping(mapping, headers)).toEqual({ duplicates: [], missing: [] })
    const out = prepareContacts(contactSheetRows(sheet!.grid), mapping, ['hannah.weiss@riverarts.example'])
    const by = (s: string) => out.filter((r) => r.status === s).map((r) => r.line)
    expect(by('ready')).toEqual([2, 3, 4, 6])
    expect(by('duplicate')).toEqual([7, 10])
    expect(by('error')).toEqual([8, 9])
    expect(out.find((r) => r.line === 6)!.record!.phone).toBe('5553017788')
  })
})
