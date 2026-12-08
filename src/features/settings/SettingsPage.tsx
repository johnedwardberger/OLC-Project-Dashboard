import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { initialsFor } from '@/lib/format'
import { isAdmin } from '@/lib/permissions'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { useAuth } from '@/features/auth/auth-context'
import { NewPasswordForm } from '@/features/auth/NewPasswordForm'

const profileSchema = z.object({
  display_name: z.string().trim().min(1, 'Enter your name.').max(80, 'Keep it under 80 characters.'),
})
type ProfileValues = z.infer<typeof profileSchema>

export default function SettingsPage() {
  const location = useLocation()
  const passwordRef = useRef<HTMLElement>(null)
  const focus = (location.state as { focus?: string } | null)?.focus

  useEffect(() => {
    if (focus === 'password') {
      passwordRef.current?.scrollIntoView({ block: 'start' })
      passwordRef.current?.querySelector('input')?.focus()
    }
  }, [focus])

  return (
    <>
      <PageHeader title="Settings" />
      <div className="flex max-w-xl flex-col gap-6">
        <ProfileSection />
        <section ref={passwordRef} aria-labelledby="password-heading" className="rounded border border-border bg-surface p-6">
          <h2 id="password-heading" className="mb-1 font-serif text-lg font-bold">
            Change password
          </h2>
          <p className="mb-5 text-sm text-muted">You stay signed in after changing it.</p>
          <NewPasswordForm submitLabel="Change password" onDone={() => void toast.success('Your password has been changed.')} />
        </section>
      </div>
    </>
  )
}

function ProfileSection() {
  const { profile, refreshProfile } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    values: { display_name: profile?.display_name ?? '' },
  })
  if (!profile) return null

  const onSubmit = handleSubmit(async ({ display_name }) => {
    setError(null)
    const { error: err } = await supabase
      .from('profiles')
      .update({ display_name, avatar_initials: initialsFor(display_name, profile.email) })
      .eq('id', profile.id)
    if (err) {
      setError(err.message)
      return
    }
    await refreshProfile()
    toast.success('Profile saved.')
  })

  return (
    <section aria-labelledby="profile-heading" className="rounded border border-border bg-surface p-6">
      <h2 id="profile-heading" className="mb-5 font-serif text-lg font-bold">
        Profile
      </h2>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <FormField id="display-name" label="Name" error={formState.errors.display_name?.message}>
          <Input autoComplete="name" {...register('display_name')} />
        </FormField>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-ink">Email</span>
          <span className="text-[15px] text-ink">{profile.email}</span>
          <span className="text-[13px] text-muted">Only the admin can change sign-in emails.</span>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-ink">Role</span>
          <span className="text-[15px] text-ink">{isAdmin(profile) ? 'Admin' : 'Member'}</span>
        </div>
        <Button type="submit" className="self-start" disabled={formState.isSubmitting || !formState.isDirty}>
          {formState.isSubmitting ? 'Saving…' : 'Save profile'}
        </Button>
      </form>
    </section>
  )
}
