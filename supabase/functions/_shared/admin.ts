// Shared plumbing for the admin Edge Functions (Deno).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { RuleError, requireActiveAdmin, type Caller } from './rules.ts'

const ALLOWED_ORIGINS = (Deno.env.get('APP_ORIGINS') ?? 'https://olc-projectdashboard.github.io,https://johnedwardberger.github.io,http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

export function allowedOrigins(): string[] {
  return ALLOWED_ORIGINS
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? ''
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] ?? '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

/** The service-role client. The key is injected by Supabase and never leaves the server. */
function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')!
  let key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (secretKeys) {
    try {
      const parsed = JSON.parse(secretKeys) as Record<string, string>
      key = parsed['default'] ?? Object.values(parsed)[0] ?? key
    } catch {
      // keep the legacy key
    }
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export interface AdminContext {
  admin: SupabaseClient
  caller: Caller & { label: string }
  body: Record<string, unknown>
}

/** Writes one audit log row. Failures are logged, never shown to the user. */
export async function audit(
  ctx: AdminContext,
  action: string,
  target: { id: string | null; label: string | null },
  details: Record<string, unknown> = {},
) {
  const { error } = await ctx.admin.from('admin_audit_log').insert({
    actor: ctx.caller.id,
    actor_label: ctx.caller.label,
    action,
    target_user: target.id,
    target_label: target.label,
    details,
    created_by: ctx.caller.id,
  })
  if (error) console.error('audit insert failed', error)
}

export async function loadTarget(ctx: AdminContext, id: string) {
  const { data, error } = await ctx.admin.from('profiles').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) throw new RuleError('That user no longer exists.', 404)
  return data as { id: string; display_name: string; email: string; role: string; status: string }
}

export function labelOf(p: { display_name: string; email: string }) {
  return `${p.display_name || p.email} <${p.email}>`
}

/**
 * Wraps a handler: CORS, JSON parsing, and the server-side check that the
 * caller is the active admin. Every admin function goes through this.
 */
export function adminHandler(fn: (ctx: AdminContext) => Promise<Record<string, unknown>>) {
  return async (req: Request): Promise<Response> => {
    const headers = { ...corsHeaders(req), 'Content-Type': 'application/json' }
    if (req.method === 'OPTIONS') return new Response('ok', { headers })
    if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Use POST.' }), { status: 405, headers })

    try {
      const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
      if (!token) throw new RuleError('Please sign in again.', 401)

      const admin = serviceClient()
      const { data: userData, error: userError } = await admin.auth.getUser(token)
      if (userError || !userData.user) throw new RuleError('Please sign in again.', 401)

      const { data: profile } = await admin
        .from('profiles')
        .select('id, role, status, display_name, email')
        .eq('id', userData.user.id)
        .maybeSingle()
      requireActiveAdmin(profile)

      let body: Record<string, unknown> = {}
      try {
        body = (await req.json()) as Record<string, unknown>
      } catch {
        body = {}
      }

      const result = await fn({ admin, caller: { ...profile, label: labelOf(profile) }, body })
      return new Response(JSON.stringify(result), { status: 200, headers })
    } catch (e) {
      const status = e instanceof RuleError ? e.status : 500
      const message =
        e instanceof RuleError
          ? e.message
          : e && typeof e === 'object' && 'message' in e
            ? String((e as { message: unknown }).message)
            : 'Something went wrong.'
      if (status === 500) console.error(e)
      return new Response(JSON.stringify({ error: message }), { status, headers })
    }
  }
}
