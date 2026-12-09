import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Download, Upload } from 'lucide-react'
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
import { useProjects } from '@/features/projects/hooks'
import { useTasks } from '@/features/tasks/hooks'
import { usePeople } from '@/features/people/usePeople'
import { downloadCsv } from '@/lib/csv'
import { exportFileName, projectsCsv, tasksCsv } from '@/features/export/csvExports'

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
        <ImportExportSection />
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

function ImportExportSection() {
  const { data: projects } = useProjects()
  const { data: tasks } = useTasks(null)
  const { data: people } = usePeople()
  return (
    <section aria-labelledby="data-heading" className="rounded border border-border bg-surface p-6">
      <h2 id="data-heading" className="mb-1 font-serif text-lg font-bold">
        Import and export
      </h2>
      <p className="mb-5 text-sm text-muted">
        Bring in projects or tasks from Excel or CSV, or download everything as CSV files that open in Excel. Exports include archived
        projects.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Button variant="secondary" asChild>
          <Link to="/import?type=projects">
            <Upload aria-hidden="true" strokeWidth={1.5} /> Import projects
          </Link>
        </Button>
        <Button variant="secondary" asChild>
          <Link to="/import?type=tasks">
            <Upload aria-hidden="true" strokeWidth={1.5} /> Import tasks
          </Link>
        </Button>
        <Button
          variant="secondary"
          disabled={!projects?.length}
          onClick={() => {
            downloadCsv(exportFileName('all projects'), projectsCsv(projects ?? [], people))
            toast.success(`Exported ${projects?.length ?? 0} projects.`)
          }}
        >
          <Download aria-hidden="true" strokeWidth={1.5} /> Export all projects
        </Button>
        <Button
          variant="secondary"
          disabled={!tasks?.length}
          onClick={() => {
            downloadCsv(exportFileName('all tasks'), tasksCsv(tasks ?? [], projects, people))
            toast.success(`Exported ${tasks?.length ?? 0} tasks.`)
          }}
        >
          <Download aria-hidden="true" strokeWidth={1.5} /> Export all tasks
        </Button>
      </div>
    </section>
  )
}
