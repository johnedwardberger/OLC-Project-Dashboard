import type { DirectoryUser } from '@/lib/admin-api'

type DisplayStatus = 'Active' | 'Invited' | 'Deactivated'

function displayStatus(u: Pick<DirectoryUser, 'status' | 'invited'>): DisplayStatus {
  if (u.status === 'deactivated') return 'Deactivated'
  if (u.invited) return 'Invited'
  return 'Active'
}

const styles: Record<DisplayStatus, { text: string; dot: string }> = {
  Active: { text: 'text-on-track', dot: 'bg-strip-green' },
  Invited: { text: 'text-at-risk', dot: 'bg-strip-amber' },
  Deactivated: { text: 'text-muted', dot: 'bg-strip-none' },
}

/** Colored text plus a dot: color is never the only signal. */
export function StatusBadge({ user }: { user: Pick<DirectoryUser, 'status' | 'invited'> }) {
  const s = displayStatus(user)
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${styles[s].text}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${styles[s].dot}`} />
      {s}
    </span>
  )
}

export function RoleLabel({ role }: { role: string }) {
  return role === 'admin' ? (
    <span className="rounded-sm border border-brass/50 px-1.5 py-px text-[11px] font-semibold tracking-[.08em] text-navy uppercase">
      Admin
    </span>
  ) : (
    <span className="text-[13px] text-muted">Member</span>
  )
}
