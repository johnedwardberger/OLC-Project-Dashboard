import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase, appBaseUrl } from './supabase'
import type { Role, UserStatus } from './permissions'

export interface DirectoryUser {
  id: string
  display_name: string
  email: string
  role: Role
  status: UserStatus
  must_change_password: boolean
  created_at: string
  last_sign_in_at: string | null
  last_seen_at: string | null
  invited: boolean
}

export interface AuditEntry {
  id: string
  actor: string | null
  actor_label: string | null
  action: string
  target_user: string | null
  target_label: string | null
  details: Record<string, unknown>
  created_at: string
}

/** Calls an admin Edge Function and turns its error reply into a plain message. */
async function callAdmin<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      try {
        const payload = (await error.context.json()) as { error?: string }
        if (payload.error) throw new Error(payload.error)
      } catch (e) {
        if (e instanceof Error && e.message) throw e
      }
    }
    throw new Error(error.message || 'Something went wrong. Please try again.')
  }
  return data as T
}

export const adminApi = {
  listUsers: async (): Promise<DirectoryUser[]> => {
    const { data, error } = await supabase.rpc('admin_user_directory')
    if (error) throw new Error(error.message)
    return (data ?? []) as DirectoryUser[]
  },

  auditLog: async (limit = 50): Promise<AuditEntry[]> => {
    const { data, error } = await supabase
      .from('admin_audit_log')
      .select('id, actor, actor_label, action, target_user, target_label, details, created_at')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) throw new Error(error.message)
    return (data ?? []) as AuditEntry[]
  },

  createUser: (input: { display_name: string; email: string; mode: 'invite' | 'password'; password?: string }) =>
    callAdmin<{ id: string }>('admin-create-user', { ...input, redirect_to: appBaseUrl() }),

  updateUser: (input: { user_id: string; display_name?: string; email?: string }) =>
    callAdmin<{ id: string; changed: string[] }>('admin-update-user', input),

  setStatus: (user_id: string, status: UserStatus) => callAdmin<{ id: string }>('admin-set-status', { user_id, status }),

  deleteUser: (user_id: string, confirm_name: string) =>
    callAdmin<{ id: string }>('admin-delete-user', { user_id, confirm_name }),

  resetPassword: (user_id: string) =>
    callAdmin<{ id: string }>('admin-reset-password', { user_id, redirect_to: appBaseUrl() }),

  transferAdmin: async (newAdminId: string) => {
    const { error } = await supabase.rpc('transfer_admin', { new_admin: newAdminId })
    if (error) throw new Error(error.message)
  },
}

/** Plain-English labels for audit log actions. */
export const auditActionLabels: Record<string, string> = {
  create_user: 'Added user',
  update_user: 'Edited user',
  deactivate_user: 'Deactivated user',
  reactivate_user: 'Reactivated user',
  delete_user: 'Deleted user',
  reset_password: 'Sent password reset',
  transfer_admin: 'Transferred admin role',
}

/** A strong random temporary password: 14 characters, no look-alike letters. */
export function generateTempPassword(length = 14): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const bytes = new Uint32Array(length)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}
