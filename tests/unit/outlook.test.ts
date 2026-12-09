import { describe, expect, it } from 'vitest'
import { graphSearchTerm, mergePeople, readOutlookConfig, toMeetingPick, toPersonPick } from '@/features/outlook/logic'

const CLIENT = '11111111-2222-3333-4444-555555555555'

describe('readOutlookConfig', () => {
  it('accepts a client id with a tenant id or domain', () => {
    expect(readOutlookConfig(CLIENT, 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')).toEqual({ clientId: CLIENT, tenantId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' })
    expect(readOutlookConfig(` ${CLIENT} `, 'contoso.onmicrosoft.com')?.tenantId).toBe('contoso.onmicrosoft.com')
  })
  it('turns Outlook off when either value is missing or malformed', () => {
    expect(readOutlookConfig(undefined, 'contoso.com')).toBeNull()
    expect(readOutlookConfig('not-a-guid', 'contoso.com')).toBeNull()
    expect(readOutlookConfig(CLIENT, '')).toBeNull()
    expect(readOutlookConfig(CLIENT, 'common stuff')).toBeNull()
  })
})

describe('people', () => {
  it('maps a People API result to contact fields', () => {
    expect(
      toPersonPick({
        displayName: 'Maria Lopez',
        jobTitle: 'Account manager',
        companyName: 'Northwind',
        scoredEmailAddresses: [{ address: 'Maria@Northwind.com' }],
        phones: [
          { type: 'mobile', number: '555-0100' },
          { type: 'business', number: '555-0199' },
        ],
      }),
    ).toEqual({ name: 'Maria Lopez', email: 'maria@northwind.com', role: 'Account manager', organization: 'Northwind', phone: '555-0199' })
  })
  it('falls back to department and skips empty records', () => {
    expect(toPersonPick({ displayName: 'Sam', department: 'Finance', mail: 'sam@x.org' })?.organization).toBe('Finance')
    expect(toPersonPick({ displayName: '  ' })).toBeNull()
  })
  it('merges both APIs by email, keeping the fuller details', () => {
    const merged = mergePeople([
      [{ name: 'Sam Lee', email: 'sam@x.org', role: '', organization: '', phone: '' }],
      [
        { name: 'Sam Lee', email: 'sam@x.org', role: 'Analyst', organization: 'X', phone: '1' },
        { name: 'Ana', email: 'ana@x.org', role: '', organization: '', phone: '' },
      ],
    ])
    expect(merged).toHaveLength(2)
    expect(merged[0]).toMatchObject({ role: 'Analyst', organization: 'X', phone: '1' })
  })
  it('keeps search text safe for OData $search', () => {
    expect(graphSearchTerm(' "Maria"  \\ Lo ')).toBe('Maria Lo')
  })
})

describe('toMeetingPick', () => {
  it('uses the local start date, organizer first, and leaves out rooms and duplicates', () => {
    const m = toMeetingPick({
      id: 'e1',
      subject: 'Design review',
      start: { dateTime: '2026-12-10T14:30:00.0000000' },
      organizer: { emailAddress: { name: 'Pat Morgan', address: 'pat@x.org' } },
      attendees: [
        { type: 'required', emailAddress: { name: 'Lopez, Maria', address: 'maria@x.org' } },
        { type: 'required', emailAddress: { name: 'Pat Morgan', address: 'pat@x.org' } },
        { type: 'resource', emailAddress: { name: 'Room 4B', address: 'room4b@x.org' } },
        { type: 'optional', emailAddress: { name: '', address: 'guest@y.com' } },
      ],
      location: { displayName: 'Room 4B' },
    })
    expect(m).toEqual({
      id: 'e1',
      title: 'Design review',
      date: '2026-12-10',
      time: '14:30',
      attendees: ['Pat Morgan', 'Lopez Maria', 'guest@y.com'],
      location: 'Room 4B',
    })
  })
  it('names untitled meetings and skips events without a start', () => {
    expect(toMeetingPick({ id: 'e2', subject: '', start: { dateTime: '2026-12-11T09:00:00' } })?.title).toBe('Untitled meeting')
    expect(toMeetingPick({ id: 'e3', start: null })).toBeNull()
  })
})
