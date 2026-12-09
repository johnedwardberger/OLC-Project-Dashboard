import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useMatch, useNavigate } from 'react-router-dom'
import { useProjects } from '@/features/projects/hooks'
import type { Project } from '@/features/projects/types'
import type { Metric } from '@/features/metrics/types'
import { GlobalActionsContext, type GlobalActions, type PaletteMode } from './context'
import { GO_KEYS, isTypingTarget, overlayOpen } from './shortcuts'

// Everything here loads on first use, so the shell stays small.
const CommandPalette = lazy(() => import('./CommandPalette'))
const ShortcutsDialog = lazy(() => import('./ShortcutsDialog'))
const ProjectFormDialog = lazy(() =>
  import('@/features/projects/ProjectFormDialog').then((m) => ({
    default: m.ProjectFormDialog,
  })),
)
const TaskDialog = lazy(() =>
  import('@/features/tasks/TaskDialog').then((m) => ({
    default: m.TaskDialog,
  })),
)
const StatusUpdateDialog = lazy(() =>
  import('@/features/projects/StatusUpdateDialog').then((m) => ({
    default: m.StatusUpdateDialog,
  })),
)
const LogValueDialog = lazy(() =>
  import('@/features/metrics/MetricDialogs').then((m) => ({
    default: m.LogValueDialog,
  })),
)

/** Command palette, "+ New" actions and keyboard shortcuts for every signed-in page. */
export function GlobalActionsProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const match = useMatch('/projects/:projectId/*')
  const projectId = match?.params.projectId
  const { data: projects } = useProjects()
  const current = projects?.find((p) => p.id === projectId)

  const [palette, setPalette] = useState<PaletteMode | null>(null)
  const [shortcuts, setShortcuts] = useState(false)
  const [newProject, setNewProject] = useState(false)
  const [newTask, setNewTask] = useState(false)
  const [updateFor, setUpdateFor] = useState<Project | null>(null)
  const [metric, setMetric] = useState<Metric | null>(null)
  // Mount a lazy dialog only once it has been asked for, then keep it for quick reopening.
  const [used, setUsed] = useState<Set<string>>(() => new Set())
  const markUsed = useCallback((k: string) => setUsed((s) => (s.has(k) ? s : new Set(s).add(k))), [])

  const actions = useMemo<GlobalActions>(
    () => ({
      openPalette: (mode = 'search') => {
        markUsed('palette')
        setPalette(mode)
      },
      newProject: () => {
        markUsed('project')
        setNewProject(true)
      },
      newTask: () => {
        markUsed('task')
        setNewTask(true)
      },
      postUpdate: () => {
        const p = current
        if (p) {
          markUsed('update')
          setUpdateFor(p)
        } else {
          markUsed('palette')
          setPalette('update')
        }
      },
      logMetric: () => {
        markUsed('palette')
        setPalette('metric')
      },
      showShortcuts: () => {
        markUsed('shortcuts')
        setShortcuts(true)
      },
    }),
    [markUsed, current],
  )

  useEffect(() => {
    let goPending = 0
    const onKey = (e: KeyboardEvent) => {
      // Ctrl/Cmd+K works everywhere, even in a text field.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((m) => (m ? null : 'search'))
        markUsed('palette')
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(e.target) || overlayOpen()) return

      const key = e.key.toLowerCase()
      if (goPending && Date.now() - goPending < 1200 && GO_KEYS[key]) {
        e.preventDefault()
        goPending = 0
        navigate(GO_KEYS[key]!)
        return
      }
      goPending = 0
      if (key === 'g') {
        goPending = Date.now()
      } else if (key === 'n') {
        e.preventDefault()
        actions.newTask()
      } else if (e.key === '/') {
        e.preventDefault()
        actions.openPalette()
      } else if (e.key === '?') {
        e.preventDefault()
        actions.showShortcuts()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [actions, navigate, markUsed])

  return (
    <GlobalActionsContext.Provider value={actions}>
      {children}
      <Suspense fallback={null}>
        {used.has('palette') ? (
          <CommandPalette
            mode={palette}
            onClose={() => setPalette(null)}
            onPickUpdate={(p) => {
              setPalette(null)
              markUsed('update')
              setUpdateFor(p)
            }}
            onPickMetric={(m) => {
              setPalette(null)
              markUsed('metric')
              setMetric(m)
            }}
          />
        ) : null}
        {used.has('shortcuts') ? <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} /> : null}
        {used.has('project') ? <ProjectFormDialog open={newProject} onOpenChange={setNewProject} /> : null}
        {used.has('task') ? <TaskDialog open={newTask} onOpenChange={setNewTask} defaults={{ project_id: projectId }} /> : null}
        {used.has('update') && updateFor ? (
          <StatusUpdateDialog open={Boolean(updateFor)} onOpenChange={(o) => !o && setUpdateFor(null)} project={updateFor} />
        ) : null}
        {used.has('metric') ? <LogValueDialog metric={metric} onOpenChange={(o) => !o && setMetric(null)} /> : null}
      </Suspense>
    </GlobalActionsContext.Provider>
  )
}
