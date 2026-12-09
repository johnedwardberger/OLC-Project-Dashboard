import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/auth-context'
import { usePeople } from '@/features/people/usePeople'
import { phaseOptions, useAppSettings } from '@/features/settings/useAppSettings'
import { parseTags } from '@/lib/tags'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { useCreateProject, useProjects, useUpdateProject } from './hooks'
import { allSectors } from './list-logic'
import type { Project } from './types'

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter a project name.').max(120, 'Keep the name under 120 characters.'),
    client: z.string().trim().max(120),
    sector: z.string().trim().max(120, 'Keep the sector under 120 characters.'),
    description: z.string().trim().max(5000),
    phase: z.string().min(1),
    lead: z.string(),
    start_date: z.string(),
    target_date: z.string(),
    tags: z.string().max(500),
  })
  .refine((v) => !v.start_date || !v.target_date || v.target_date >= v.start_date, {
    path: ['target_date'],
    message: 'The target date must be on or after the start date.',
  })
type Values = z.infer<typeof schema>

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this project; leave out to create a new one. */
  project?: Project
}

export function ProjectFormDialog({ open, onOpenChange, project }: Props) {
  const { profile } = useAuth()
  const { data: people } = usePeople()
  const { data: settings } = useAppSettings()
  const navigate = useNavigate()
  const create = useCreateProject()
  const update = useUpdateProject()
  const [error, setError] = useState<string | null>(null)
  const phases = phaseOptions(settings, project?.phase)
  const { data: projects } = useProjects()
  const sectors = allSectors(projects ?? [])

  const { register, handleSubmit, formState, reset } = useForm<Values>({
    resolver: zodResolver(schema),
    values: open
      ? {
          name: project?.name ?? '',
          client: project?.client ?? '',
          sector: project?.sector ?? '',
          description: project?.description ?? '',
          phase: project?.phase ?? phases[0] ?? 'Planning',
          lead: project ? (project.lead ?? '') : (profile?.id ?? ''),
          start_date: project?.start_date ?? '',
          target_date: project?.target_date ?? '',
          tags: project?.tags.join(', ') ?? '',
        }
      : undefined,
  })

  const close = (o: boolean) => {
    if (!o) {
      setError(null)
      reset()
    }
    onOpenChange(o)
  }

  const onSubmit = handleSubmit(async (v) => {
    setError(null)
    const input = {
      name: v.name,
      client: v.client,
      sector: v.sector,
      description: v.description,
      phase: v.phase,
      lead: v.lead || null,
      start_date: v.start_date || null,
      target_date: v.target_date || null,
      tags: parseTags(v.tags),
    }
    try {
      if (project) {
        await update.mutateAsync({ id: project.id, patch: input })
        toast.success('Project saved.')
        close(false)
      } else {
        const created = await create.mutateAsync(input)
        toast.success(`${created.name} created.`)
        close(false)
        void navigate(`/projects/${created.id}`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the project.')
    }
  })

  const leadChoices = (people ?? []).filter((p) => p.status === 'active' || p.id === project?.lead)

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent title={project ? 'Edit project' : 'New project'} className="max-w-lg">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <FormField id="project-name" label="Name" error={formState.errors.name?.message}>
            <Input autoComplete="off" autoFocus {...register('name')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="project-sector"
              label="Sector (optional)"
              hint="Groups projects on the Projects page. Pick one or type a new one."
              error={formState.errors.sector?.message}
            >
              <Input autoComplete="off" list="project-sector-options" {...register('sector')} />
            </FormField>
            <FormField id="project-client" label="Client (optional)" error={formState.errors.client?.message}>
              <Input autoComplete="off" {...register('client')} />
            </FormField>
          </div>
          <datalist id="project-sector-options">
            {sectors.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <FormField id="project-description" label="Description (optional)" error={formState.errors.description?.message}>
            <Textarea rows={3} {...register('description')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="project-phase" label="Phase">
              <Select {...register('phase')}>
                {phases.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="project-lead" label="Lead">
              <Select {...register('lead')}>
                <option value="">No lead</option>
                {leadChoices.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name || p.email}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="project-start" label="Start date (optional)">
              <Input type="date" {...register('start_date')} />
            </FormField>
            <FormField id="project-target" label="Target date (optional)" error={formState.errors.target_date?.message}>
              <Input type="date" {...register('target_date')} />
            </FormField>
          </div>
          <FormField id="project-tags" label="Tags (optional)" hint="Separate tags with commas, for example: website, Q1">
            <Input autoComplete="off" {...register('tags')} />
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={formState.isSubmitting}>
              {formState.isSubmitting ? 'Saving…' : project ? 'Save changes' : 'Create project'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
