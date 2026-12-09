import { useState } from 'react'
import { KeyRound, MoreHorizontal, Pencil, Plus, Power, Trash2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/auth-context'
import { adminApi, type DirectoryUser } from '@/lib/admin-api'
import { formatShortDate } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/EmptyState'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { RoleLabel, StatusBadge } from './StatusBadge'
import { useDirectory, useRefreshAdmin } from './useAdminData'
import { AddUserDialog } from './AddUserDialog'
import { EditUserDialog } from './EditUserDialog'
import { DeleteUserDialog } from './DeleteUserDialog'

export function UsersSection() {
  const { profile } = useAuth()
  const { data: users, isLoading, error } = useDirectory()
  const refresh = useRefreshAdmin()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<DirectoryUser | null>(null)
  const [deleting, setDeleting] = useState<DirectoryUser | null>(null)

  const setStatus = async (u: DirectoryUser, status: 'active' | 'deactivated') => {
    try {
      await adminApi.setStatus(u.id, status)
      refresh()
      if (status === 'deactivated') {
        toast.success(`${u.display_name} is deactivated and signed out.`, {
          action: {
            label: 'Undo',
            onClick: () => {
              void adminApi.setStatus(u.id, 'active').then(() => {
                refresh()
                toast.success(`${u.display_name} is active again.`)
              })
            },
          },
        })
      } else {
        toast.success(`${u.display_name} is active again.`)
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not change the status.')
    }
  }

  const resetPassword = async (u: DirectoryUser) => {
    try {
      await adminApi.resetPassword(u.id)
      refresh()
      toast.success(`Password reset email sent to ${u.email}.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not send the reset email.')
    }
  }

  return (
    <section aria-labelledby="users-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="users-heading" className="font-serif text-lg font-bold">
            Users
          </h2>
          <p className="text-sm text-muted">Everyone who can sign in. Deactivate someone to remove their access.</p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" strokeWidth={1.5} /> Add user
        </Button>
      </div>

      {error ? <Alert tone="error">{error.message}</Alert> : null}

      {isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading users">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : users && users.length <= 1 ? (
        <>
          {users.length === 1 ? <UsersTable users={users} meId={profile?.id} onEdit={setEditing} onDelete={setDeleting} onStatus={setStatus} onReset={resetPassword} /> : null}
          <EmptyState
            icon={UserPlus}
            title="Only you so far"
            description="Add your colleagues so they can sign in with their own email and password."
            action={<Button onClick={() => setAdding(true)}>Add user</Button>}
          />
        </>
      ) : users ? (
        <UsersTable users={users} meId={profile?.id} onEdit={setEditing} onDelete={setDeleting} onStatus={setStatus} onReset={resetPassword} />
      ) : null}

      <AddUserDialog open={adding} onOpenChange={setAdding} onDone={refresh} />
      <EditUserDialog user={editing} onClose={() => setEditing(null)} onDone={refresh} />
      <DeleteUserDialog user={deleting} onClose={() => setDeleting(null)} onDone={refresh} />
    </section>
  )
}

interface TableProps {
  users: DirectoryUser[]
  meId: string | undefined
  onEdit: (u: DirectoryUser) => void
  onDelete: (u: DirectoryUser) => void
  onStatus: (u: DirectoryUser, s: 'active' | 'deactivated') => void
  onReset: (u: DirectoryUser) => void
}

function UsersTable({ users, meId, onEdit, onDelete, onStatus, onReset }: TableProps) {
  return (
    <div className="relative overflow-x-auto rounded border border-border bg-surface">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-border">
            {['Name', 'Email', 'Role', 'Status', 'Last sign-in', 'Created'].map((h) => (
              <th key={h} scope="col" className="label-caps px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const isMe = u.id === meId
            const lastSignIn = u.last_seen_at ?? u.last_sign_in_at
            return (
              <tr key={u.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3 font-semibold text-ink">
                  {u.display_name || '—'}
                  {isMe ? <span className="ml-1.5 text-[13px] font-normal text-muted">(you)</span> : null}
                </td>
                <td className="px-4 py-3 text-ink">{u.email}</td>
                <td className="px-4 py-3">
                  <RoleLabel role={u.role} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge user={u} />
                </td>
                <td className="px-4 py-3 text-muted">{lastSignIn ? formatShortDate(lastSignIn) : 'Never'}</td>
                <td className="px-4 py-3 text-muted">{formatShortDate(u.created_at)}</td>
                <td className="px-2 py-2 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className="inline-flex size-9 items-center justify-center rounded text-muted hover:bg-page"
                      aria-label={`Actions for ${u.display_name || u.email}`}
                    >
                      <MoreHorizontal aria-hidden="true" strokeWidth={1.5} className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onEdit(u)}>
                        <Pencil aria-hidden="true" strokeWidth={1.5} /> Edit name and email
                      </DropdownMenuItem>
                      {!isMe ? (
                        <>
                          <DropdownMenuItem disabled={u.status !== 'active'} onSelect={() => onReset(u)}>
                            <KeyRound aria-hidden="true" strokeWidth={1.5} /> Send password reset
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {u.status === 'active' ? (
                            <DropdownMenuItem onSelect={() => onStatus(u, 'deactivated')}>
                              <Power aria-hidden="true" strokeWidth={1.5} /> Deactivate
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onSelect={() => onStatus(u, 'active')}>
                              <Power aria-hidden="true" strokeWidth={1.5} /> Reactivate
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onSelect={() => onDelete(u)} className="text-off-track [&_svg]:!text-off-track">
                            <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete permanently
                          </DropdownMenuItem>
                        </>
                      ) : (
                        <p className="max-w-56 px-3 py-2 text-[13px] text-muted">
                          To deactivate or delete your own account, transfer the admin role first.
                        </p>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
