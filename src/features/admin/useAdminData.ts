import { useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/lib/admin-api'

export const adminKeys = {
  users: ['admin', 'users'] as const,
  audit: ['admin', 'audit'] as const,
}

export function useDirectory() {
  return useQuery({ queryKey: adminKeys.users, queryFn: adminApi.listUsers })
}

export function useAuditLog() {
  return useQuery({ queryKey: adminKeys.audit, queryFn: () => adminApi.auditLog(50) })
}

/** Refresh the users table and the audit log after an admin action. */
export function useRefreshAdmin() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: adminKeys.users })
    void qc.invalidateQueries({ queryKey: adminKeys.audit })
  }
}
