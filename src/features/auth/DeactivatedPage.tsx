import { Link } from 'react-router-dom'
import { AuthLayout } from './AuthLayout'

export default function DeactivatedPage() {
  return (
    <AuthLayout title="Your account is deactivated">
      <p className="text-[15px] leading-relaxed text-ink">
        You can no longer sign in to OLC Project Dashboard. If you think this is a mistake, contact the admin.
      </p>
      <div className="mt-6 border-t border-border pt-5 text-sm">
        <Link to="/sign-in" className="font-semibold text-navy underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  )
}
