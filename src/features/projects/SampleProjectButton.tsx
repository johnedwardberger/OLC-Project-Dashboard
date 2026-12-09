import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { friendlyDbError } from './api'

/** Creates a deletable example project so a new workspace isn't empty, then opens it. */
export function SampleProjectButton({ variant = 'secondary' }: { variant?: 'primary' | 'secondary' }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const create = useMutation({
    mutationFn: async (): Promise<string> => {
      const { data, error } = await supabase.rpc('create_sample_project')
      if (error) throw friendlyDbError(error)
      return data as string
    },
    onSuccess: (id) => {
      for (const key of [['projects'], ['tasks'], ['activity'], ['tool']]) void qc.invalidateQueries({ queryKey: key })
      toast.success('Sample project created. Delete it from its ••• menu whenever you like.')
      navigate(`/projects/${id}`)
    },
    onError: (e) => toast.error(e.message),
  })
  return (
    <Button variant={variant} disabled={create.isPending} onClick={() => create.mutate()}>
      <Sparkles aria-hidden="true" strokeWidth={1.5} /> {create.isPending ? 'Creating…' : 'Try a sample project'}
    </Button>
  )
}
