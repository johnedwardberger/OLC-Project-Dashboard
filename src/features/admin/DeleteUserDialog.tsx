import { useState } from 'react'
import { toast } from 'sonner'
import { adminApi, type DirectoryUser } from '@/lib/admin-api'
import { Dialog, DialogContent, DialogFooter, DialogClose } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'

interface Props {
  user: DirectoryUser | null
  onClose: () => void
  onDone: () => void
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

export function DeleteUserDialog({ user, onClose, onDone }: Props) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = user ? user.display_name || user.email : ''
  const matches = Boolean(user) && norm(typed) !== '' && norm(typed) === norm(name)

  const close = () => {
    setTyped('')
    setError(null)
    onClose()
  }

  const onDelete = async () => {
    if (!user || !matches) return
    setBusy(true)
    setError(null)
    try {
      await adminApi.deleteUser(user.id, typed)
      onDone()
      toast.success(`${name} was deleted.`)
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the user.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={Boolean(user)} onOpenChange={(o) => (!o ? close() : undefined)}>
      <DialogContent
        title="Delete user permanently?"
        description={
          <>
            <strong className="text-ink">{name}</strong> will no longer be able to sign in, and this can't be undone. Anything
            they created stays and shows as "Former user". To keep their name on their work, deactivate them instead.
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void onDelete()
          }}
          className="flex flex-col gap-4"
        >
          {error ? <Alert tone="error">{error}</Alert> : null}
          <FormField id="confirm-name" label={`Type "${name}" to confirm`}>
            <Input autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="danger" disabled={!matches || busy}>
              {busy ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
