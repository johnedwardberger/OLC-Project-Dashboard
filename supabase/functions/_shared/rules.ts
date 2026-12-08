// Pure validation shared by the admin Edge Functions and unit-tested with Vitest.
// No imports, so it runs in both Deno and Node.

export const MIN_PASSWORD_LENGTH = 10

export interface Caller {
  id: string
  role: string
  status: string
}

export class RuleError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export function requireActiveAdmin(caller: Caller | null): asserts caller is Caller {
  if (!caller || caller.role !== 'admin' || caller.status !== 'active') {
    throw new RuleError('Only the admin can do this.', 403)
  }
}

/** The admin cannot deactivate, delete or demote themselves (spec 3.3). */
export function forbidSelf(caller: Caller, targetId: string, action: string) {
  if (caller.id === targetId) {
    throw new RuleError(`You cannot ${action} your own account. Transfer the admin role first.`, 400)
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function cleanEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (!EMAIL_RE.test(email)) throw new RuleError('Enter a valid email address.')
  return email
}

export function cleanName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (!name) throw new RuleError('Enter a name.')
  if (name.length > 80) throw new RuleError('Keep the name under 80 characters.')
  return name
}

export function cleanPassword(value: unknown): string {
  const pw = typeof value === 'string' ? value : ''
  if (pw.length < MIN_PASSWORD_LENGTH) {
    throw new RuleError(`The temporary password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  }
  return pw
}

export function cleanId(value: unknown): string {
  const id = typeof value === 'string' ? value.trim() : ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new RuleError('Missing or invalid user id.')
  return id
}

/** Only redirect emailed links back to the app itself. */
export function cleanRedirect(value: unknown, allowedOrigins: string[]): string | undefined {
  if (typeof value !== 'string' || !value) return undefined
  try {
    const u = new URL(value)
    return allowedOrigins.includes(u.origin) ? value : undefined
  } catch {
    return undefined
  }
}

/** Typed-name confirmation for deletes: case and extra spaces don't matter. */
export function namesMatch(typed: unknown, actual: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
  return typeof typed === 'string' && norm(typed) !== '' && norm(typed) === norm(actual)
}
