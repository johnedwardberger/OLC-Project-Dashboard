import { describe, expect, it } from 'vitest'
import { normalizeSupabaseUrl } from '@/lib/env'

describe('Supabase URL setting', () => {
  it('accepts the usual forms', () => {
    const want = 'https://abcdefghijklmnopqrst.supabase.co'
    expect(normalizeSupabaseUrl(want)).toBe(want)
    expect(normalizeSupabaseUrl(`${want}/`)).toBe(want)
    expect(normalizeSupabaseUrl(`${want}/rest/v1/`)).toBe(want)
    expect(normalizeSupabaseUrl(' abcdefghijklmnopqrst.supabase.co ')).toBe(want)
    expect(normalizeSupabaseUrl('abcdefghijklmnopqrst')).toBe(want)
    expect(normalizeSupabaseUrl(`"${want}"`)).toBe(want)
    expect(normalizeSupabaseUrl('http://localhost:54321')).toBe('http://localhost:54321')
  })

  it('rejects values that are not addresses', () => {
    expect(normalizeSupabaseUrl('')).toBe('')
    expect(normalizeSupabaseUrl('sb_publishable_abc123')).toBe('')
    expect(normalizeSupabaseUrl('not a url')).toBe('')
  })
})
