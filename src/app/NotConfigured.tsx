import { AuthLayout } from '@/features/auth/AuthLayout'
import { configProblem } from '@/lib/env'

/** Shown when the build has no usable Supabase URL or key, instead of a blank page. */
export function NotConfigured() {
  return (
    <AuthLayout title="Almost ready">
      <p className="text-[15px] leading-relaxed">
        The app can't connect to its database yet. {configProblem}
      </p>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        Fix it in GitHub under Settings, Secrets and variables, Actions, then re-run the "Deploy app to GitHub Pages"
        workflow. The README explains each step.
      </p>
    </AuthLayout>
  )
}
