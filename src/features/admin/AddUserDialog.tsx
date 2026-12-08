import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Copy, RefreshCw } from 'lucide-react'
import { adminApi, generateTempPassword } from '@/lib/admin-api'
import { MIN_PASSWORD_LENGTH } from '@/lib/permissions'
import { Dialog, DialogContent, DialogFooter, DialogClose } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'

const schema = z
  .object({
    display_name: z.string().trim().min(1, 'Enter their name.').max(80),
    email: z.string().trim().email('Enter a valid email address.'),
    mode: z.enum(['invite', 'password']),
    password: z.string(),
  })
  .refine((v) => v.mode === 'invite' || v.password.length >= MIN_PASSWORD_LENGTH, {
    path: ['password'],
    message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
  })
type Values = z.infer<typeof schema>

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}

export function AddUserDialog({ open, onOpenChange, onDone }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<{ name: string; email: string; password?: string } | null>(null)
  const { register, handleSubmit, control, setValue, reset, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { display_name: '', email: '', mode: 'invite', password: '' },
  })
  const mode = useWatch({ control, name: 'mode' })
  const password = useWatch({ control, name: 'password' })

  const close = (next: boolean) => {
    if (!next) {
      reset({ display_name: '', email: '', mode: 'invite', password: '' })
      setError(null)
      setCreated(null)
    }
    onOpenChange(next)
  }

  const onSubmit = handleSubmit(async (v) => {
    setError(null)
    try {
      await adminApi.createUser({
        display_name: v.display_name,
        email: v.email,
        mode: v.mode,
        password: v.mode === 'password' ? v.password : undefined,
      })
      onDone()
      if (v.mode === 'invite') {
        toast.success(`Invite sent to ${v.email}.`)
        close(false)
      } else {
        setCreated({ name: v.display_name, email: v.email, password: v.password })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the user.')
    }
  })

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent title={created ? 'User added' : 'Add user'}>
        {created ? (
          <div className="flex flex-col gap-4 text-[15px]">
            <p>
              {created.name} can now sign in with <strong>{created.email}</strong> and this temporary password. They'll be
              asked to choose their own at first sign-in.
            </p>
            <div className="flex items-center gap-2 rounded border border-border bg-page px-3 py-2 font-mono text-[15px]">
              <span className="flex-1 break-all">{created.password}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(created.password ?? '')
                  toast.success('Password copied.')
                }}
              >
                <Copy aria-hidden="true" strokeWidth={1.5} /> Copy
              </Button>
            </div>
            <p className="text-sm text-muted">Share it privately, for example in person or by phone. It won't be shown again.</p>
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
            {error ? <Alert tone="error">{error}</Alert> : null}
            <FormField id="new-name" label="Name" error={formState.errors.display_name?.message}>
              <Input autoComplete="off" autoFocus {...register('display_name')} />
            </FormField>
            <FormField id="new-email" label="Email" error={formState.errors.email?.message}>
              <Input type="email" autoComplete="off" {...register('email')} />
            </FormField>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-[13px] font-semibold text-ink">How will they get in?</legend>
              <label className="flex cursor-pointer items-start gap-2.5 rounded border border-border p-3 has-[:checked]:border-navy">
                <input type="radio" value="invite" className="mt-1 accent-navy" {...register('mode')} />
                <span>
                  <span className="block text-sm font-semibold">Send invite email</span>
                  <span className="block text-[13px] text-muted">They get a link and choose their own password.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 rounded border border-border p-3 has-[:checked]:border-navy">
                <input
                  type="radio"
                  value="password"
                  className="mt-1 accent-navy"
                  {...register('mode', {
                    onChange: () => {
                      if (!password) setValue('password', generateTempPassword())
                    },
                  })}
                />
                <span>
                  <span className="block text-sm font-semibold">Set a temporary password</span>
                  <span className="block text-[13px] text-muted">You share it with them; they must change it at first sign-in.</span>
                </span>
              </label>
            </fieldset>

            {mode === 'password' ? (
              <FormField id="temp-password" label="Temporary password" error={formState.errors.password?.message}>
                <div className="flex gap-2">
                  <Input autoComplete="off" className="font-mono" {...register('password')} />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    aria-label="Generate a new password"
                    onClick={() => setValue('password', generateTempPassword(), { shouldValidate: true })}
                  >
                    <RefreshCw aria-hidden="true" strokeWidth={1.5} />
                  </Button>
                </div>
              </FormField>
            ) : null}

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={formState.isSubmitting}>
                {formState.isSubmitting ? 'Adding…' : mode === 'invite' ? 'Send invite' : 'Add user'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
