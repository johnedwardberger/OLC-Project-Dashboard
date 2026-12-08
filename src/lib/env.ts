const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? ''
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? ''

/**
 * Accepts the forms people tend to paste: the full URL, the URL without
 * https://, a trailing slash or /rest/v1 path, or just the 20-letter project ID.
 * Returns '' when the value can't be a Supabase URL.
 */
export function normalizeSupabaseUrl(value: string): string {
  let v = value.trim().replace(/^["']|["']$/g, '').trim()
  if (!v) return ''
  if (/^[a-z0-9]{20}$/.test(v)) return `https://${v}.supabase.co`
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`
  try {
    const u = new URL(v)
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return ''
    return `${u.protocol}//${u.host}`
  } catch {
    return ''
  }
}

export const env = {
  supabaseUrl: normalizeSupabaseUrl(rawUrl),
  supabaseAnonKey: rawKey.trim().replace(/^["']|["']$/g, '').trim(),
}

/** What is wrong with the build settings, in plain words; null when fine. */
export const configProblem: string | null = !rawUrl.trim()
  ? 'The VITE_SUPABASE_URL secret is missing.'
  : !env.supabaseUrl
    ? 'The VITE_SUPABASE_URL secret is not a valid address. It should look like https://abcdefghijklmnopqrst.supabase.co'
    : !env.supabaseAnonKey
      ? 'The VITE_SUPABASE_ANON_KEY secret is missing.'
      : null

export const isConfigured = configProblem === null
