import { FolderKanban } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { useAuth } from '@/features/auth/auth-context'
import { formatLongDay, greeting } from '@/lib/format'

export default function DashboardPage() {
  const { profile } = useAuth()
  const firstName = profile?.display_name.split(/\s+/)[0] ?? ''
  const now = new Date()

  return (
    <>
      <PageHeader title={`${greeting(now)}${firstName ? `, ${firstName}` : ''}`} subtitle={formatLongDay(now)} />
      <EmptyState
        icon={FolderKanban}
        title="No projects yet"
        description="Projects, health and milestones will show here once the Projects area is built in the next phases."
      />
    </>
  )
}
