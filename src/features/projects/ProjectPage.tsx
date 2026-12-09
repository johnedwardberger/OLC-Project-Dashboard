import { lazy, Suspense, useState } from 'react'
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { Archive, ArchiveRestore, ChevronLeft, MessageSquarePlus, MoreHorizontal, Pencil, SlidersHorizontal, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { HealthBadge } from '@/components/HealthBadge'
import { StaleFlag } from '@/features/tracking/AlertFlags'
import { useStaleProjects } from '@/features/tracking/alerts'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { personName, usePeople } from '@/features/people/usePeople'
import NotFoundPage from '@/app/NotFoundPage'
import { useDeleteProject, useProject, useUpdateProject } from './hooks'
import { ProjectFormDialog } from './ProjectFormDialog'
import { StatusUpdateDialog } from './StatusUpdateDialog'
import { OverviewTab } from './OverviewTab'
import { ActivityTab } from './ActivityTab'
import { ProjectTasksTab } from '@/features/tasks/ProjectTasksTab'
import { FilesTab } from '@/features/files/FilesTab'
import { TOOLS, type ToolKey } from '@/features/tools/registry'
import { ToolGate, ToolsDialog } from '@/features/tools/ToolsControls'
import { RisksTab } from '@/features/tools/risks/RisksTab'
import { DecisionsTab } from '@/features/tools/decisions/DecisionsTab'
import { ContactsTab } from '@/features/tools/contacts/ContactsTab'
import { TemplatesTab } from '@/features/tools/templates/TemplatesTab'
import type { Project } from './types'

// The note editor is large, so it loads only when the Notes tab opens.
const NotesTab = lazy(() => import('@/features/notes/NotesTab').then((m) => ({ default: m.NotesTab })))
// Meetings use the same editor; the budget pulls in the charting library.
const MeetingsTab = lazy(() => import('@/features/tools/meetings/MeetingsTab'))
const BudgetTab = lazy(() => import('@/features/tools/budget/BudgetTab'))

const toolElement: Record<ToolKey, (projectId: string) => React.ReactNode> = {
  risks: (id) => <RisksTab projectId={id} />,
  decisions: (id) => <DecisionsTab projectId={id} />,
  meetings: (id) => <MeetingsTab projectId={id} />,
  contacts: (id) => <ContactsTab projectId={id} />,
  budget: (id) => <BudgetTab projectId={id} />,
  templates: (id) => <TemplatesTab projectId={id} />,
}

export default function ProjectPage() {
  const { projectId = '' } = useParams()
  const { data: project, isLoading, error } = useProject(projectId)

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading project">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-5 w-96" />
        <Skeleton className="h-48" />
      </div>
    )
  }
  if (error) return <Alert tone="error">{error.message}</Alert>
  if (!project) {
    return (
      <>
        <PageHeader title="Project not found" />
        <p className="text-[15px]">
          This project doesn't exist or was deleted.{' '}
          <Link to="/projects" className="font-semibold text-navy underline underline-offset-4">
            Go to Projects
          </Link>
        </p>
      </>
    )
  }
  return <ProjectView project={project} />
}

function ProjectView({ project }: { project: Project }) {
  const { data: people } = usePeople()
  const navigate = useNavigate()
  const update = useUpdateProject()
  const remove = useDeleteProject()
  const [editing, setEditing] = useState(false)
  const [posting, setPosting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [choosingTools, setChoosingTools] = useState(false)
  const base = `/projects/${project.id}`
  const stale = useStaleProjects().has(project.id)

  const setArchived = (archived: boolean) => {
    update.mutate(
      { id: project.id, patch: { archived } },
      {
        onSuccess: () => {
          if (archived) {
            toast.success(`${project.name} is archived.`, {
              action: { label: 'Undo', onClick: () => update.mutate({ id: project.id, patch: { archived: false } }) },
            })
          } else {
            toast.success(`${project.name} is back in the active list.`)
          }
        },
      },
    )
  }

  const dates =
    project.start_date || project.target_date
      ? `${formatDate(project.start_date) || 'No start date'} – ${formatDate(project.target_date) || 'No target date'}`
      : null

  return (
    <>
      <Link to="/projects" className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> Projects
      </Link>

      {project.archived ? (
        <Alert className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span>This project is archived. It is hidden from the Projects list and the dashboard.</span>
          <Button size="sm" variant="secondary" onClick={() => setArchived(false)}>
            <ArchiveRestore aria-hidden="true" strokeWidth={1.5} /> Restore
          </Button>
        </Alert>
      ) : null}

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title break-words">{project.name}</h1>
            <HealthBadge health={project.health} />
            {stale ? <StaleFlag /> : null}
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {project.sector ? <Meta label="Sector">{project.sector}</Meta> : null}
            <Meta label="Phase">{project.phase}</Meta>
            <Meta label="Lead">{project.lead ? personName(people, project.lead) : 'No lead'}</Meta>
            {dates ? <Meta label="Dates">{dates}</Meta> : null}
            {project.client ? <Meta label="Client">{project.client}</Meta> : null}
            {project.tags.length ? (
              <Meta label="Tags">
                <span className="flex flex-wrap gap-1">
                  {project.tags.map((t) => (
                    <span key={t} className="rounded-sm border border-border px-1.5 py-px text-[12px] text-muted">
                      {t}
                    </span>
                  ))}
                </span>
              </Meta>
            ) : null}
          </dl>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setPosting(true)}>
            <MessageSquarePlus aria-hidden="true" strokeWidth={1.5} /> Post status update
          </Button>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" strokeWidth={1.5} /> Edit
          </Button>
          <Button variant="secondary" onClick={() => setChoosingTools(true)}>
            <SlidersHorizontal aria-hidden="true" strokeWidth={1.5} /> Tools
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="inline-flex size-10 items-center justify-center rounded border border-border bg-surface text-muted hover:bg-page"
              aria-label="More project actions"
            >
              <MoreHorizontal aria-hidden="true" strokeWidth={1.5} className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {project.archived ? (
                <DropdownMenuItem onSelect={() => setArchived(false)}>
                  <ArchiveRestore aria-hidden="true" strokeWidth={1.5} /> Restore from archive
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => setArchived(true)}>
                  <Archive aria-hidden="true" strokeWidth={1.5} /> Archive
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDeleting(true)} className="text-off-track [&_svg]:!text-off-track">
                <Trash2 aria-hidden="true" strokeWidth={1.5} /> Delete project
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <nav aria-label="Project sections" className="mb-6 flex gap-6 relative overflow-x-auto border-b border-border">
        {[
          { to: base, label: 'Overview', end: true },
          { to: `${base}/tasks`, label: 'Tasks', end: false },
          { to: `${base}/notes`, label: 'Notes', end: false },
          { to: `${base}/files`, label: 'Files', end: false },
          ...TOOLS.filter((t) => project.enabled_tools.includes(t.key)).map((t) => ({ to: `${base}/${t.key}`, label: t.label, end: false })),
          { to: `${base}/activity`, label: 'Activity', end: false },
        ].map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cn(
                '-mb-px border-b-2 px-0.5 pb-2.5 text-sm font-semibold whitespace-nowrap transition-colors',
                isActive ? 'border-brass text-ink' : 'border-transparent text-muted hover:text-ink',
              )
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>

      <Routes>
        <Route
          index
          element={<OverviewTab project={project} onPostUpdate={() => setPosting(true)} onChooseTools={() => setChoosingTools(true)} />}
        />
        <Route path="tasks" element={<ProjectTasksTab projectId={project.id} />} />
        <Route
          path="notes"
          element={
            <Suspense fallback={<Skeleton className="h-80" aria-label="Loading notes" />}>
              <NotesTab projectId={project.id} />
            </Suspense>
          }
        />
        <Route path="files" element={<FilesTab projectId={project.id} />} />
        {TOOLS.map((t) => (
          <Route
            key={t.key}
            path={t.key}
            element={
              <ToolGate project={project} tool={t.key}>
                <Suspense fallback={<Skeleton className="h-80" aria-label={`Loading ${t.label}`} />}>{toolElement[t.key](project.id)}</Suspense>
              </ToolGate>
            }
          />
        ))}
        <Route path="activity" element={<ActivityTab projectId={project.id} />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>

      <ProjectFormDialog open={editing} onOpenChange={setEditing} project={project} />
      <StatusUpdateDialog open={posting} onOpenChange={setPosting} project={project} />
      <ToolsDialog project={project} open={choosingTools} onOpenChange={setChoosingTools} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${project.name}?`}
        description="This permanently removes the project with its status updates, milestones, tasks, notes, files and tool data. It can't be undone. To keep it out of the way instead, archive it."
        confirmLabel="Delete project"
        onConfirm={async () => {
          await remove.mutateAsync(project.id)
          toast.success(`${project.name} was deleted.`)
          void navigate('/projects', { replace: true })
        }}
      />
    </>
  )
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="label-caps">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  )
}
