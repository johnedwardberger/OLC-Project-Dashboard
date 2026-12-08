import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ShieldCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { adminApi, type DirectoryUser } from '@/lib/admin-api'
import { useAuth } from '@/features/auth/auth-context'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/EmptyState'
import { useDirectory } from './useAdminData'

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

export default function TransferAdminPage() {
  const { profile, refreshProfile } = useAuth()
  const { data: users, isLoading } = useDirectory()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [targetId, setTargetId] = useState('')
  const [step, setStep] = useState<'pick' | 'confirm'>('pick')
  const [typedName, setTypedName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!profile) return null
  const candidates = (users ?? []).filter((u) => u.id !== profile.id && u.status === 'active' && !u.invited)
  const target: DirectoryUser | undefined = candidates.find((u) => u.id === targetId)
  const targetName = target ? target.display_name || target.email : ''
  const nameOk = Boolean(target) && norm(typedName) === norm(targetName)

  const onConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!target || !nameOk || !password) return
    setBusy(true)
    setError(null)
    try {
      // Re-check the admin's own password before handing over the role.
      const { error: pwError } = await supabase.auth.signInWithPassword({ email: profile.email, password })
      if (pwError) {
        setError('Your password is not correct.')
        return
      }
      await adminApi.transferAdmin(target.id)
      qc.clear()
      await refreshProfile()
      toast.success(`${targetName} is now the admin. You are a member.`)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The transfer did not go through. Nothing changed.')
    } finally {
      setBusy(false)
    }
  }

  if (isLoading) return <Skeleton className="h-48 max-w-xl" />

  if (candidates.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="No one to transfer to yet"
        description="The new admin must be an active user who has signed in at least once. Add a user first."
      />
    )
  }

  return (
    <section aria-labelledby="transfer-heading" className="max-w-xl rounded border border-border bg-surface p-6">
      <h2 id="transfer-heading" className="mb-1 font-serif text-lg font-bold">
        Transfer admin role
      </h2>
      <p className="mb-5 text-sm text-muted">There is always exactly one admin. Handing the role over makes you a regular member.</p>

      {step === 'pick' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (target) setStep('confirm')
          }}
          className="flex flex-col gap-4"
        >
          <FormField id="new-admin" label="New admin">
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="h-10 w-full rounded border border-border bg-surface px-3 text-[15px] text-ink focus-visible:border-navy"
            >
              <option value="">Choose a user…</option>
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.display_name || u.email} ({u.email})
                </option>
              ))}
            </select>
          </FormField>
          <Button type="submit" className="self-start" disabled={!target}>
            Continue
          </Button>
        </form>
      ) : (
        <form onSubmit={onConfirm} className="flex flex-col gap-4">
          <Alert tone="info">
            <strong>{targetName}</strong> will become the admin. You will become a regular member and lose access to this page.
          </Alert>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <FormField id="confirm-new-admin" label={`Type "${targetName}" to confirm`}>
            <Input autoComplete="off" value={typedName} onChange={(e) => setTypedName(e.target.value)} />
          </FormField>
          <FormField id="confirm-password" label="Your password">
            <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setStep('pick')
                setTypedName('')
                setPassword('')
                setError(null)
              }}
            >
              Back
            </Button>
            <Button type="submit" disabled={!nameOk || !password || busy}>
              {busy ? 'Transferring…' : 'Transfer admin role'}
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
