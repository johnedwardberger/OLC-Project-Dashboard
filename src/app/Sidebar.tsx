import { NavLink } from 'react-router-dom'
import { BrandMark } from '@/components/BrandMark'
import { useAuth } from '@/features/auth/auth-context'
import { isAdmin } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { mainNav, secondaryNav, type NavItem } from './nav'
import { prefetchRoute } from './routeLoaders'

interface SidebarProps {
  onNavigate?: () => void
  /** Count shown on the Dashboard item (Needs attention). */
  attentionCount?: number
}

export function Sidebar({ onNavigate, attentionCount = 0 }: SidebarProps) {
  const { profile } = useAuth()
  const admin = isAdmin(profile)

  const renderItem = (item: NavItem) => {
    if (item.adminOnly && !admin) return null
    const Icon = item.icon
    return (
      <li key={item.to}>
        <NavLink
          to={item.to}
          end={item.to === '/'}
          onClick={onNavigate}
          onMouseEnter={() => prefetchRoute(item.to)}
          onFocus={() => prefetchRoute(item.to)}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2.5 rounded px-3 py-2.5 text-sm font-medium text-sidebar-text transition-colors hover:bg-navy-hover hover:text-white',
              isActive && 'bg-navy-hover font-semibold text-white',
            )
          }
        >
          <Icon aria-hidden="true" strokeWidth={1.5} className="size-[18px]" />
          {item.label}
          {item.to === '/' && attentionCount > 0 ? (
            <span className="ml-auto rounded-full bg-strip-amber px-[7px] py-px text-[11px] font-bold text-[#1F1300]">
              <span className="sr-only">Needs attention: </span>
              {attentionCount}
            </span>
          ) : null}
        </NavLink>
      </li>
    )
  }

  return (
    <nav aria-label="Main" className="on-navy flex h-full flex-col bg-navy px-3.5 py-5">
      <div className="flex items-center gap-2.5 px-2.5 pt-1 pb-[18px]">
        <BrandMark />
        <span className="font-serif text-[17px] leading-tight font-bold text-white">OLC Project Dashboard</span>
      </div>
      <div aria-hidden="true" className="mx-2.5 mb-3 h-px bg-brass/60" />
      <ul className="flex flex-col gap-1">{mainNav.map(renderItem)}</ul>
      <ul className="mt-auto flex flex-col gap-1 border-t border-white/10 pt-3">{secondaryNav.map(renderItem)}</ul>
    </nav>
  )
}
