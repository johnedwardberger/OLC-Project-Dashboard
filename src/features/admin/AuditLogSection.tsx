import { format } from 'date-fns'
import { auditActionLabels, type AuditEntry } from '@/lib/admin-api'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { useAuditLog } from './useAdminData'

function nameOnly(label: string | null): string {
  if (!label) return 'Former user'
  return label.replace(/\s*<[^>]*>\s*$/, '') || label
}

function describeChanges(e: AuditEntry): string | null {
  if (e.action === 'create_user') return e.details.mode === 'password' ? 'with a temporary password' : 'by invite email'
  if (e.action === 'update_user') {
    const parts = Object.entries(e.details).map(([field, v]) => {
      const change = v as { from?: string; to?: string }
      return `${field === 'display_name' ? 'name' : field}: ${change.from ?? ''} → ${change.to ?? ''}`
    })
    return parts.join('; ') || null
  }
  return null
}

export function AuditLogSection() {
  const { data, isLoading, error } = useAuditLog()

  return (
    <section aria-labelledby="audit-heading" className="flex flex-col gap-4">
      <div>
        <h2 id="audit-heading" className="font-serif text-lg font-bold">
          Audit log
        </h2>
        <p className="text-sm text-muted">Every admin action, newest first. Showing the last 50.</p>
      </div>
      {error ? <Alert tone="error">{error.message}</Alert> : null}
      {isLoading ? (
        <Skeleton className="h-32" />
      ) : data && data.length === 0 ? (
        <p className="rounded border border-border bg-surface px-4 py-6 text-sm text-muted">
          No admin actions yet. Adding, editing or deactivating a user will show here.
        </p>
      ) : data ? (
        <div className="relative overflow-x-auto rounded border border-border bg-surface">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                {['When', 'Who', 'Action', 'User', 'Details'].map((h) => (
                  <th key={h} scope="col" className="label-caps px-4 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((e) => (
                <tr key={e.id} className="border-b border-border align-top last:border-0">
                  <td className="px-4 py-3 whitespace-nowrap text-muted">{format(new Date(e.created_at), 'MM/dd/yy h:mm a')}</td>
                  <td className="px-4 py-3">{nameOnly(e.actor_label)}</td>
                  <td className="px-4 py-3 font-semibold">{auditActionLabels[e.action] ?? e.action}</td>
                  <td className="px-4 py-3">{e.target_label ?? '—'}</td>
                  <td className="px-4 py-3 text-muted">{describeChanges(e) ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  )
}
