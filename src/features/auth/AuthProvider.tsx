import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryClient } from '@/lib/query-client'
import type { Profile } from '@/lib/permissions'
import { AuthContext, type AuthState } from './auth-context'

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  return (data as Profile | null) ?? null
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null)
      setProfileError(null)
      return
    }
    try {
      const p = await fetchProfile(s.user.id)
      setProfile(p)
      setProfileError(p ? null : 'Your account has no profile yet. Ask the admin to check your account.')
      if (p?.status === 'active') {
        // Best effort; failure here should never block the app.
        void supabase.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', s.user.id)
      }
    } catch (e) {
      // A deactivated user is blocked by Row Level Security, so the read returns nothing.
      setProfile(null)
      const message =
        e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : String(e)
      setProfileError(`Could not load your profile: ${message}`)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return
      setSession(data.session)
      await loadProfile(data.session)
      if (!cancelled) setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_OUT') {
        setProfile(null)
        queryClient.clear()
      }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // Defer: calling Supabase inside this callback can deadlock the auth lock.
        setTimeout(() => void loadProfile(s), 0)
      }
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  // Re-check the profile when the tab regains focus, so a deactivated user is signed out promptly.
  useEffect(() => {
    const onFocus = () => {
      if (session) void loadProfile(session)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [session, loadProfile])

  // Live updates to the signed-in user's own profile: a role transfer or a
  // deactivation by the admin reaches this browser without a refresh.
  const userId = session?.user.id
  const lastRole = useRef<string | null>(null)
  const sessionRef = useRef<Session | null>(null)
  useEffect(() => {
    lastRole.current = profile?.role ?? null
    sessionRef.current = session
  }, [profile?.role, session])
  useEffect(() => {
    if (!userId) return
    const channel = supabase
      .channel(`profile-${userId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
        (payload) => {
          const next = payload.new as Partial<Profile>
          if (next.role && lastRole.current && next.role !== lastRole.current) {
            toast.success(next.role === 'admin' ? 'You are now the admin.' : 'You are now a member. The admin role was transferred.')
          }
          void loadProfile(sessionRef.current)
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [userId, loadProfile])

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      profile,
      profileError,
      refreshProfile: () => loadProfile(session),
      signOut: async () => {
        await supabase.auth.signOut()
      },
    }),
    [loading, session, profile, profileError, loadProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
