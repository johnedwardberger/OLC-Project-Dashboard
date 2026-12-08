import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <p className="text-[15px]">
        That page doesn't exist.{' '}
        <Link to="/" className="font-semibold text-navy underline underline-offset-4">
          Go to the dashboard
        </Link>
      </p>
    </>
  )
}
