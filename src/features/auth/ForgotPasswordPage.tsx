import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { supabase, appBaseUrl } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { AuthLayout } from './AuthLayout'
import { emailOnlySchema, friendlyAuthError, type EmailOnlyValues } from './schemas'

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<EmailOnlyValues>({ resolver: zodResolver(emailOnlySchema) })

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appBaseUrl() })
    if (err) {
      setError(friendlyAuthError(err.message))
      return
    }
    setSentTo(email)
  })

  return (
    <AuthLayout title="Reset your password" subtitle="Enter your email and we will send you a link to choose a new password.">
      {sentTo ? (
        <Alert tone="success">If {sentTo} has an account, a reset link is on its way. Check your inbox.</Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <FormField id="email" label="Email" error={formState.errors.email?.message}>
            <Input type="email" autoComplete="email" autoFocus {...register('email')} />
          </FormField>
          <Button type="submit" size="lg" disabled={formState.isSubmitting} className="mt-2">
            {formState.isSubmitting ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
      <div className="mt-6 border-t border-border pt-5 text-sm">
        <Link to="/sign-in" className="font-semibold text-navy underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  )
}
