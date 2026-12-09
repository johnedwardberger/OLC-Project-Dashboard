import type { Project } from '@/features/projects/types'

export interface PhaseRow {
  key: string
  /** The saved name, or null for a phase added in this edit. */
  original: string | null
  name: string
}

/** Saved name -> new name, for phases renamed in this edit. */
export function phaseRenames(rows: PhaseRow[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of rows) {
    const name = r.name.trim()
    if (r.original && name && name !== r.original) out[r.original] = name
  }
  return out
}

/** Every tag in use with how many projects carry it, most used first. */
export function tagCounts(projects: Pick<Project, 'tags'>[]): [string, number][] {
  const m = new Map<string, number>()
  for (const p of projects) for (const t of p.tags) m.set(t, (m.get(t) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

export interface WorkspaceValues {
  workspace_name: string
  currency: string
  stale_update_days: string
  blocked_alert_days: string
  max_upload_mb: string
}

export interface WorkspaceSave {
  workspace_name: string
  currency: string
  stale_update_days: number
  blocked_alert_days: number
  max_upload_mb: number
}

function isCurrency(code: string): boolean {
  try {
    new Intl.NumberFormat('en-US', { style: 'currency', currency: code })
    return /^[A-Z]{3}$/.test(code)
  } catch {
    return false
  }
}

const whole = (s: string, min: number, max: number): number | null => {
  if (!/^\d+$/.test(s.trim())) return null
  const n = Number(s)
  return n >= min && n <= max ? n : null
}

export function validateWorkspace(v: WorkspaceValues): {
  errors: Partial<Record<keyof WorkspaceValues, string>>
  values: WorkspaceSave | null
} {
  const errors: Partial<Record<keyof WorkspaceValues, string>> = {}
  const name = v.workspace_name.trim()
  if (!name) errors.workspace_name = 'Enter a name.'
  const currency = v.currency.trim().toUpperCase()
  if (!isCurrency(currency)) errors.currency = 'Enter a three-letter currency code, such as USD.'
  const stale = whole(v.stale_update_days, 1, 365)
  if (stale === null) errors.stale_update_days = 'Enter a whole number from 1 to 365.'
  const blocked = whole(v.blocked_alert_days, 1, 365)
  if (blocked === null) errors.blocked_alert_days = 'Enter a whole number from 1 to 365.'
  const upload = whole(v.max_upload_mb, 1, 50)
  if (upload === null) errors.max_upload_mb = 'Enter a whole number from 1 to 50.'
  if (Object.keys(errors).length) return { errors, values: null }
  return {
    errors,
    values: {
      workspace_name: name,
      currency,
      stale_update_days: stale!,
      blocked_alert_days: blocked!,
      max_upload_mb: upload!,
    },
  }
}
