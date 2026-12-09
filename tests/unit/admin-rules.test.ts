import { describe, expect, it } from 'vitest'
import {
  RuleError,
  cleanEmail,
  cleanId,
  cleanName,
  cleanPassword,
  cleanRedirect,
  forbidSelf,
  namesMatch,
  requireActiveAdmin,
} from '../../supabase/functions/_shared/rules.ts'

const admin = { id: '00000000-0000-0000-0000-0000000000a1', role: 'admin', status: 'active' }

describe('admin Edge Function rules', () => {
  it('only lets the active admin through', () => {
    expect(() => requireActiveAdmin(admin)).not.toThrow()
    expect(() => requireActiveAdmin({ ...admin, role: 'member' })).toThrow(RuleError)
    expect(() => requireActiveAdmin({ ...admin, status: 'deactivated' })).toThrow(RuleError)
    expect(() => requireActiveAdmin(null)).toThrow(RuleError)
    try {
      requireActiveAdmin({ ...admin, role: 'member' })
    } catch (e) {
      expect((e as RuleError).status).toBe(403)
    }
  })

  it('stops the admin acting on their own account', () => {
    expect(() => forbidSelf(admin, admin.id, 'delete')).toThrow(/Transfer the admin role first/)
    expect(() => forbidSelf(admin, '00000000-0000-0000-0000-0000000000b2', 'delete')).not.toThrow()
  })

  it('validates input', () => {
    expect(cleanEmail('  Pat@Example.COM ')).toBe('pat@example.com')
    expect(() => cleanEmail('nope')).toThrow()
    expect(cleanName('  Pat   Boss ')).toBe('Pat Boss')
    expect(() => cleanName('   ')).toThrow()
    expect(() => cleanPassword('short')).toThrow(/10/)
    expect(cleanPassword('long-enough-pw')).toBe('long-enough-pw')
    expect(() => cleanId('abc')).toThrow()
    expect(cleanId(admin.id)).toBe(admin.id)
  })

  it('only redirects emailed links back to the app', () => {
    const allowed = ['https://olc-projectdashboard.github.io']
    expect(cleanRedirect('https://olc-projectdashboard.github.io/OLC-Project-Dashboard/', allowed)).toBe(
      'https://olc-projectdashboard.github.io/OLC-Project-Dashboard/',
    )
    expect(cleanRedirect('https://evil.example.com/', allowed)).toBeUndefined()
    expect(cleanRedirect(undefined, allowed)).toBeUndefined()
  })

  it('matches the typed name for deletes loosely', () => {
    expect(namesMatch(' pat  boss ', 'Pat Boss')).toBe(true)
    expect(namesMatch('Pat', 'Pat Boss')).toBe(false)
    expect(namesMatch('', '')).toBe(false)
  })
})
