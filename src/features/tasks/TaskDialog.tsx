import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { Alert } from '@/components/ui/alert'
import { formatDate } from '@/lib/format'
import { usePeople } from '@/features/people/usePeople'
import { useMilestones, useProjects } from '@/features/projects/hooks'
import { PRIORITIES, TASK_STATUSES } from './logic'
import { useCreateTask, useDeleteTaskWithUndo, useUpdateTask } from './hooks'
import type { Task, TaskPriority, TaskStatus } from './types'

const schema = z
  .object({
    title: z.string().trim().min(1, 'Enter a title.').max(300),
    description: z.string().max(10000),
    project_id: z.string().min(1, 'Choose a project.'),
    status: z.enum(['todo', 'doing', 'blocked', 'done']),
    priority: z.enum(['low', 'med', 'high']),
    assignee: z.string(),
    start_date: z.string(),
    due_date: z.string(),
    milestone_id: z.string(),
  })
  .refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, {
    path: ['due_date'],
    message: 'The due date must be on or after the start date.',
  })
type Values = z.infer<typeof schema>

export interface TaskDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this task; leave out to create one. */
  task?: Task | null
  /** Starting values for a new task. */
  defaults?: { project_id?: string; status?: TaskStatus; due_date?: string }
  /** Hide the project picker (the task belongs to the page's project). */
  fixedProject?: boolean
}

export function TaskDialog(props: TaskDialogProps) {
  const { open, onOpenChange, task } = props
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={task ? 'Edit task' : 'New task'} className="max-w-lg">
        {open ? <TaskForm key={task?.id ?? 'new'} {...props} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function TaskForm({ onOpenChange, task, defaults, fixedProject }: TaskDialogProps) {
  const { data: people } = usePeople()
  const { data: projects } = useProjects()
  const create = useCreateTask()
  const update = useUpdateTask()
  const deleteWithUndo = useDeleteTaskWithUndo()
  const [error, setError] = useState<string | null>(null)

  const { register, handleSubmit, formState, control, setValue } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: task?.title ?? '',
      description: task?.description ?? '',
      project_id: task?.project_id ?? defaults?.project_id ?? '',
      status: task?.status ?? defaults?.status ?? 'todo',
      priority: task?.priority ?? 'med',
      assignee: task?.assignee ?? '',
      start_date: task?.start_date ?? '',
      due_date: task?.due_date ?? defaults?.due_date ?? '',
      milestone_id: task?.milestone_id ?? '',
    },
  })
  const projectId = useWatch({ control, name: 'project_id' })
  const { data: milestones } = useMilestones(projectId)
  const openProjects = (projects ?? []).filter((p) => !p.archived || p.id === projectId)
  const assignees = (people ?? []).filter((p) => p.status === 'active' || p.id === task?.assignee)

  const onSubmit = handleSubmit(async (v) => {
    setError(null)
    const values = {
      title: v.title.trim(),
      description: v.description.trim(),
      project_id: v.project_id,
      status: v.status as TaskStatus,
      priority: v.priority as TaskPriority,
      assignee: v.assignee || null,
      start_date: v.start_date || null,
      due_date: v.due_date || null,
      milestone_id: v.milestone_id || null,
    }
    try {
      if (task) {
        await update.mutateAsync({ id: task.id, patch: values })
        toast.success('Task saved.')
      } else {
        await create.mutateAsync(values)
        const projectName = projects?.find((p) => p.id === values.project_id)?.name
        toast.success(fixedProject || !projectName ? 'Task added.' : `Task added to ${projectName}.`)
      }
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the task.')
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <FormField id="task-title" label="Title" error={formState.errors.title?.message}>
        <Input autoFocus autoComplete="off" {...register('title')} />
      </FormField>
      {!fixedProject ? (
        <FormField id="task-project" label="Project" error={formState.errors.project_id?.message}>
          <Select
            {...register('project_id', {
              onChange: () => setValue('milestone_id', ''),
            })}
          >
            <option value="">Choose a project</option>
            {openProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </FormField>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="task-status" label="Status">
          <Select {...register('status')}>
            {TASK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="task-priority" label="Priority">
          <Select {...register('priority')}>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="task-assignee" label="Assignee">
          <Select {...register('assignee')}>
            <option value="">Unassigned</option>
            {assignees.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name || p.email}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="task-milestone" label="Milestone (optional)">
          <Select {...register('milestone_id')} disabled={!projectId}>
            <option value="">None</option>
            {(milestones ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({formatDate(m.date)})
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="task-start" label="Start date (optional)">
          <Input type="date" {...register('start_date')} />
        </FormField>
        <FormField id="task-due" label="Due date (optional)" error={formState.errors.due_date?.message}>
          <Input type="date" {...register('due_date')} />
        </FormField>
      </div>
      <FormField id="task-description" label="Notes (optional)">
        <Textarea rows={4} {...register('description')} />
      </FormField>
      <div className="mt-2 flex flex-wrap items-center gap-2.5">
        {task ? (
          <Button
            type="button"
            variant="ghost"
            className="text-off-track hover:bg-off-track-tint"
            onClick={() => {
              deleteWithUndo(task)
              onOpenChange(false)
            }}
          >
            <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete
          </Button>
        ) : null}
        <div className="ml-auto flex gap-2.5">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : task ? 'Save changes' : 'Add task'}
          </Button>
        </div>
      </div>
    </form>
  )
}
