import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { adminApi, type DirectoryUser } from '@/lib/admin-api'
import { useAuth } from '@/features/auth/auth-context'
import { Dialog, DialogContent, DialogFooter, DialogClose } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'

const schema = z.object({
  display_name: z.string().trim().min(1, 'Enter a name.').max(80),
  email: z.string().trim().email('Enter a valid email address.'),
})
type Values = z.infer<typeof schema>

interface Props {
  user: DirectoryUser | null
  onClose: () => void
  onDone: () => void
}

export function EditUserDialog({ user, onClose, onDone }: Props) {
  const { profile, refreshProfile } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    values: user ? { display_name: user.display_name, email: user.email } : undefined,
  })

  const onSubmit = handleSubmit(async (v) => {
    if (!user) return
    setError(null)
    try {
      const res = await adminApi.updateUser({
        user_id: user.id,
        display_name: v.display_name !== user.display_name ? v.display_name : undefined,
        email: v.email.toLowerCase() !== user.email ? v.email : undefined,
      })
      onDone()
      if (user.id === profile?.id) await refreshProfile()
      toast.success(res.changed.length ? 'Changes saved.' : 'Nothing to change.')
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the changes.')
    }
  })

  return (
    <Dialog open={Boolean(user)} onOpenChange={(o) => (!o ? (setError(null), onClose()) : undefined)}>
      <DialogContent title="Edit user">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <FormField id="edit-name" label="Name" error={formState.errors.display_name?.message}>
            <Input autoComplete="off" {...register('display_name')} />
          </FormField>
          <FormField
            id="edit-email"
            label="Sign-in email"
            hint="They'll sign in with the new email straight away."
            error={formState.errors.email?.message}
          >
            <Input type="email" autoComplete="off" {...register('email')} />
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={formState.isSubmitting}>
              {formState.isSubmitting ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
