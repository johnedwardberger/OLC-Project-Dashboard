import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { setSession: vi.fn() } } }))

import { parseAuthFragment, routeForLinkType } from '@/lib/auth-redirect'

describe('emailed auth links', () => {
  it('ignores normal router hashes', () => {
    expect(parseAuthFragment('#/projects')).toBeNull()
    expect(parseAuthFragment('')).toBeNull()
  })

  it('reads tokens and link type', () => {
    const p = parseAuthFragment('#access_token=a&refresh_token=b&type=recovery')
    expect(p?.get('access_token')).toBe('a')
    expect(p?.get('type')).toBe('recovery')
  })

  it('reads errors', () => {
    const p = parseAuthFragment('#error=access_denied&error_description=Email+link+is+invalid')
    expect(p?.get('error_description')).toBe('Email link is invalid')
  })

  it('routes each link type to the right screen', () => {
    expect(routeForLinkType('recovery')).toBe('/reset-password')
    expect(routeForLinkType('invite')).toBe('/set-password')
    expect(routeForLinkType('magiclink')).toBe('/')
    expect(routeForLinkType(null)).toBe('/')
  })
})
