import { describe, expect, it } from 'vitest'
import { canSeeAdminArea, isActive, isAdmin, passwordProblem } from '@/lib/permissions'

describe('permission helpers', () => {
  it('treats only an active admin as admin', () => {
    expect(isAdmin({ role: 'admin', status: 'active' })).toBe(true)
    expect(isAdmin({ role: 'admin', status: 'deactivated' })).toBe(false)
    expect(isAdmin({ role: 'member', status: 'active' })).toBe(false)
    expect(isAdmin(null)).toBe(false)
  })

  it('hides the admin area from members', () => {
    expect(canSeeAdminArea({ role: 'member', status: 'active' })).toBe(false)
    expect(canSeeAdminArea({ role: 'admin', status: 'active' })).toBe(true)
  })

  it('knows active users', () => {
    expect(isActive({ status: 'active' })).toBe(true)
    expect(isActive({ status: 'deactivated' })).toBe(false)
    expect(isActive(undefined)).toBe(false)
  })

  it('requires passwords of at least 10 characters', () => {
    expect(passwordProblem('short')).toMatch(/10/)
    expect(passwordProblem('0123456789')).toBeNull()
  })
})
