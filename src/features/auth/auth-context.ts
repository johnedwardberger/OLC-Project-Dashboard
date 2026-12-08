import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Profile } from '@/lib/permissions'

export interface AuthState {
  /** True until the stored session and the profile have been loaded. */
  loading: boolean
  session: Session | null
  profile: Profile | null
  /** Set when the signed-in user's profile could not be loaded. */
  profileError: string | null
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
