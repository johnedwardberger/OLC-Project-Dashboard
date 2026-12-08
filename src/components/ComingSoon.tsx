import { Hammer } from 'lucide-react'
import { PageHeader } from './PageHeader'
import { EmptyState } from './EmptyState'

/** Placeholder for views that arrive in a later build phase. */
export function ComingSoon({ title, phase }: { title: string; phase: number }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState icon={Hammer} title="Not built yet" description={`This view arrives in build phase ${phase}.`} />
    </>
  )
}
