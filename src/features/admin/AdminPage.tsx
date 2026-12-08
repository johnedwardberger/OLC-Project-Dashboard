import { NavLink, Route, Routes } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { cn } from '@/lib/utils'
import { UsersSection } from './UsersSection'
import { AuditLogSection } from './AuditLogSection'
import TransferAdminPage from './TransferAdminPage'

const tabs = [
  { to: '/admin', label: 'Users', end: true },
  { to: '/admin/transfer', label: 'Transfer admin role', end: false },
]

export default function AdminPage() {
  return (
    <>
      <PageHeader title="Admin" />
      <nav aria-label="Admin sections" className="mb-6 flex gap-6 border-b border-border">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cn(
                '-mb-px border-b-2 px-0.5 pb-2.5 text-sm font-semibold transition-colors',
                isActive ? 'border-brass text-ink' : 'border-transparent text-muted hover:text-ink',
              )
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route
          index
          element={
            <div className="flex flex-col gap-10">
              <UsersSection />
              <AuditLogSection />
            </div>
          }
        />
        <Route path="transfer" element={<TransferAdminPage />} />
      </Routes>
    </>
  )
}
