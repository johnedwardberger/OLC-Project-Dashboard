import { Navigate, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from './auth-context'
import { AuthLayout } from './AuthLayout'
import { NewPasswordForm } from './NewPasswordForm'

interface Props {
  variant: 'reset' | 'invite' | 'forced'
}

const copy = {
  reset: { title: 'Choose a new password', subtitle: undefined, button: 'Save new password', toast: 'Your password has been changed.' },
  invite: {
    title: 'Welcome',
    subtitle: 'Choose a password to finish setting up your account.',
    button: 'Save password and continue',
    toast: 'Your account is ready.',
  },
  forced: {
    title: 'Change your password',
    subtitle: 'You signed in with a temporary password. Choose your own before you continue.',
    button: 'Save new password',
    toast: 'Your password has been changed.',
  },
} as const

/** Reset-password, invite and forced-change screens share this page. */
export default function SetPasswordPage({ variant }: Props) {
  const { session, loading, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const c = copy[variant]

  if (!loading && !session) {
    return <Navigate to="/sign-in" replace state={{ linkError: 'That link has expired. Please request a new one.' }} />
  }

  return (
    <AuthLayout title={c.title} subtitle={c.subtitle}>
      <NewPasswordForm
        submitLabel={c.button}
        onDone={async () => {
          await refreshProfile()
          toast.success(c.toast)
          navigate('/', { replace: true })
        }}
      />
    </AuthLayout>
  )
}
