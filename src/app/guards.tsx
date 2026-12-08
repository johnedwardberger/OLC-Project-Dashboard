import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { isAdmin } from '@/lib/permissions'
import { FullPageSkeleton } from '@/components/FullPageSkeleton'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

/** Everything inside requires an active, signed-in user. */
export function RequireAuth() {
  const { loading, session, profile, profileError, signOut } = useAuth()
  const location = useLocation()
  const deactivated = profile?.status === 'deactivated'

  useEffect(() => {
    if (deactivated) void signOut()
  }, [deactivated, signOut])

  if (loading) return <FullPageSkeleton />
  if (!session) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
  if (deactivated) return <Navigate to="/deactivated" replace />
  if (!profile) {
    return (
      <div className="mx-auto mt-24 flex max-w-md flex-col gap-4 px-4">
        <Alert tone="error">{profileError ?? 'Could not load your account.'}</Alert>
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    )
  }
  if (profile.must_change_password && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />
  }
  return <Outlet />
}

/** Admin-only routes. Members are sent to the dashboard. */
export function RequireAdmin() {
  const { profile } = useAuth()
  if (!isAdmin(profile)) return <Navigate to="/" replace />
  return <Outlet />
}

/** Sign-in screens: a signed-in user goes straight to the app. */
export function RedirectIfSignedIn() {
  const { loading, session, profile } = useAuth()
  if (loading) return <FullPageSkeleton />
  if (session && profile?.status === 'active') return <Navigate to="/" replace />
  return <Outlet />
}
