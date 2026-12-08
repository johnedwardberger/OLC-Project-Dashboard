import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { supabase, appBaseUrl } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { AuthLayout } from './AuthLayout'
import {
  emailOnlySchema,
  friendlyAuthError,
  signInSchema,
  type EmailOnlyValues,
  type SignInValues,
} from './schemas'

interface LocationState {
  from?: string
  linkError?: string
}

export default function SignInPage() {
  const [mode, setMode] = useState<'password' | 'magic'>('password')
  const location = useLocation()
  const state = (location.state ?? {}) as LocationState

  return (
    <AuthLayout title="Sign in" subtitle={mode === 'magic' ? 'We will email you a one-time sign-in link.' : undefined}>
      {state.linkError ? <Alert tone="error" className="mb-5">{state.linkError}</Alert> : null}
      {mode === 'password' ? <PasswordForm redirectTo={state.from ?? '/'} /> : <MagicLinkForm />}
      <div className="mt-6 flex flex-col gap-2 border-t border-border pt-5 text-sm">
        <Button variant="link" type="button" className="h-auto self-start px-0" onClick={() => setMode(mode === 'password' ? 'magic' : 'password')}>
          {mode === 'password' ? 'Email me a sign-in link instead' : 'Sign in with a password instead'}
        </Button>
        <Link to="/forgot-password" className="self-start font-semibold text-navy underline-offset-4 hover:underline">
          Forgot password?
        </Link>
      </div>
    </AuthLayout>
  )
}

function PasswordForm({ redirectTo }: { redirectTo: string }) {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<SignInValues>({ resolver: zodResolver(signInSchema) })

  const onSubmit = handleSubmit(async (values) => {
    setError(null)
    const { error: err } = await supabase.auth.signInWithPassword({ email: values.email, password: values.password })
    if (err) {
      setError(friendlyAuthError(err.message))
      return
    }
    navigate(redirectTo, { replace: true })
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="email" label="Email" error={formState.errors.email?.message}>
        <Input type="email" autoComplete="email" autoFocus {...register('email')} />
      </FormField>
      <FormField id="password" label="Password" error={formState.errors.password?.message}>
        <Input type="password" autoComplete="current-password" {...register('password')} />
      </FormField>
      <Button type="submit" size="lg" disabled={formState.isSubmitting} className="mt-2">
        {formState.isSubmitting ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  )
}

function MagicLinkForm() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<EmailOnlyValues>({ resolver: zodResolver(emailOnlySchema) })

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null)
    const { error: err } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: appBaseUrl() },
    })
    if (err) {
      setError(friendlyAuthError(err.message))
      return
    }
    setSentTo(email)
  })

  if (sentTo) {
    return (
      <Alert tone="success">
        Check your inbox. If {sentTo} has an account, a sign-in link is on its way. It works once and expires after an hour.
      </Alert>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="magic-email" label="Email" error={formState.errors.email?.message}>
        <Input type="email" autoComplete="email" autoFocus {...register('email')} />
      </FormField>
      <Button type="submit" size="lg" disabled={formState.isSubmitting} className="mt-2">
        {formState.isSubmitting ? 'Sending…' : 'Email me a link'}
      </Button>
    </form>
  )
}
