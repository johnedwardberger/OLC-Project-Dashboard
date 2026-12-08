import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { supabase } from '@/lib/supabase'
import { MIN_PASSWORD_LENGTH } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { friendlyAuthError, newPasswordSchema, type NewPasswordValues } from './schemas'

interface Props {
  submitLabel: string
  /** Runs after the password was saved. */
  onDone: () => void | Promise<void>
}

/** Shared "choose a new password" form, used for reset, invite, forced change and the profile page. */
export function NewPasswordForm({ submitLabel, onDone }: Props) {
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState, reset } = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
  })

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null)
    const { data, error: err } = await supabase.auth.updateUser({ password })
    if (err) {
      setError(friendlyAuthError(err.message))
      return
    }
    // Clear the "must change password" flag set by a temporary password.
    if (data.user) {
      await supabase.from('profiles').update({ must_change_password: false }).eq('id', data.user.id)
    }
    reset()
    await onDone()
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField
        id="new-password"
        label="New password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        error={formState.errors.password?.message}
      >
        <Input type="password" autoComplete="new-password" {...register('password')} />
      </FormField>
      <FormField id="confirm-password" label="Confirm new password" error={formState.errors.confirm?.message}>
        <Input type="password" autoComplete="new-password" {...register('confirm')} />
      </FormField>
      <Button type="submit" size="lg" disabled={formState.isSubmitting} className="mt-2">
        {formState.isSubmitting ? 'Saving…' : submitLabel}
      </Button>
    </form>
  )
}
