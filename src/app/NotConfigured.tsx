import { AuthLayout } from '@/features/auth/AuthLayout'

/** Shown when the build has no Supabase URL or key, instead of a blank page. */
export function NotConfigured() {
  return (
    <AuthLayout title="Almost ready">
      <p className="text-[15px] leading-relaxed">
        The app is not connected to its database yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
        <code>VITE_SUPABASE_ANON_KEY</code> as GitHub Actions secrets (or to <code>.env.local</code> when running locally), then
        rebuild. The README explains each step.
      </p>
    </AuthLayout>
  )
}
