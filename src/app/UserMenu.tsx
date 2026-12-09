import { useNavigate } from 'react-router-dom'
import { KeyRound, LogOut, UserRound } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-context'
import { initialsFor } from '@/lib/format'
import { isAdmin } from '@/lib/permissions'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function UserMenu() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  if (!profile) return null
  const initials = profile.avatar_initials || initialsFor(profile.display_name, profile.email)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex size-10 items-center justify-center rounded-full border border-border bg-surface text-[13px] font-semibold text-navy hover:bg-page"
      >
        <span aria-hidden="true">{initials}</span>
        <span className="sr-only">Account menu for {profile.display_name || profile.email}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            {profile.display_name || profile.email}
            {isAdmin(profile) ? (
              <span className="rounded-sm border border-brass/50 px-1.5 text-[10px] font-semibold tracking-[.08em] text-navy uppercase">Admin</span>
            ) : null}
          </div>
          <div className="text-[13px] font-normal text-muted">{profile.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/settings')}>
          <UserRound aria-hidden="true" strokeWidth={1.5} /> Profile
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate('/settings', { state: { focus: 'password' } })}>
          <KeyRound aria-hidden="true" strokeWidth={1.5} /> Change password
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut aria-hidden="true" strokeWidth={1.5} /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
