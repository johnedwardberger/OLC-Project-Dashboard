import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Dialog as D } from 'radix-ui'
import {
  BookUser,
  CheckSquare,
  CornerDownLeft,
  FileText,
  FolderKanban,
  Gauge,
  Keyboard,
  MessageSquarePlus,
  Plus,
  Search,
  SquarePlus,
  Upload,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { supabase } from '@/lib/supabase'
import { isAdmin } from '@/lib/permissions'
import { useAuth } from '@/features/auth/auth-context'
import { useProjects } from '@/features/projects/hooks'
import { useTasks } from '@/features/tasks/hooks'
import { statusLabel } from '@/features/tasks/logic'
import { metricsApi } from '@/features/metrics/hooks'
import { contactsApi, projectContactsApi } from '@/features/tools/hooks'
import type { Project } from '@/features/projects/types'
import type { Metric } from '@/features/metrics/types'
import { mainNav, secondaryNav } from '../nav'
import { useGlobalActions, type PaletteMode } from './context'
import { cleanForFilter, rank } from './search'

interface Item {
  id: string
  group: string
  label: string
  detail?: string
  icon: LucideIcon
  run: () => void
}

interface Props {
  mode: PaletteMode | null
  onClose: () => void
  onPickUpdate: (p: Project) => void
  onPickMetric: (m: Metric) => void
}

const PER_GROUP = 6

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export default function CommandPalette({ mode, onClose, onPickUpdate, onPickMetric }: Props) {
  const open = mode !== null
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <D.Content
          aria-describedby={undefined}
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded border border-border bg-surface outline-none"
        >
          {open ? <PaletteBody key={mode} mode={mode} onClose={onClose} onPickUpdate={onPickUpdate} onPickMetric={onPickMetric} /> : null}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

function PaletteBody({ mode, onClose, onPickUpdate, onPickMetric }: Props & { mode: PaletteMode }) {
  const navigate = useNavigate()
  const actions = useGlobalActions()
  const { profile } = useAuth()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const q = useDebounced(query, 120)

  const { data: projects } = useProjects()
  const { data: tasks } = useTasks(null)
  const { data: metrics } = metricsApi.useList(null, mode === 'metric')
  const { data: contacts } = contactsApi.useList(null, mode === 'search')
  const { data: links } = projectContactsApi.useList(null, mode === 'search')
  const noteQuery = cleanForFilter(q)
  const { data: notes } = useQuery({
    queryKey: ['palette-notes', noteQuery],
    enabled: mode === 'search' && noteQuery.length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const pattern = `%${noteQuery.replace(/ /g, '%')}%`
      const { data, error } = await supabase
        .from('notes')
        .select('id, title, project_id')
        .or(`title.ilike.${pattern},content_text.ilike.${pattern}`)
        .order('updated_at', { ascending: false })
        .limit(PER_GROUP)
      if (error) throw new Error(error.message)
      return data as { id: string; title: string; project_id: string }[]
    },
  })

  const go = (to: string) => () => {
    onClose()
    navigate(to)
  }
  const projectName = useMemo(() => {
    const m = new Map((projects ?? []).map((p) => [p.id, p.name]))
    return (id: string | null) => (id ? (m.get(id) ?? '') : '')
  }, [projects])
  const live = useMemo(() => (projects ?? []).filter((p) => !p.archived), [projects])

  const items = useMemo<Item[]>(() => {
    if (mode === 'update') {
      return rank(live, q, (p) => `${p.name} ${p.client} ${p.sector}`, 50).map((p) => ({
        id: `u-${p.id}`,
        group: 'Post a status update for',
        label: p.name,
        detail: p.phase,
        icon: MessageSquarePlus,
        run: () => onPickUpdate(p),
      }))
    }
    if (mode === 'metric') {
      return rank(metrics ?? [], q, (m) => `${m.name} ${projectName(m.project_id)}`, 50).map((m) => ({
        id: `m-${m.id}`,
        group: 'Log a value for',
        label: m.name,
        detail: m.project_id ? projectName(m.project_id) : 'Organization',
        icon: Gauge,
        run: () => onPickMetric(m),
      }))
    }

    const out: Item[] = []
    const commands: Item[] = [
      {
        id: 'a-task',
        group: 'Actions',
        label: 'New task',
        detail: 'N',
        icon: CheckSquare,
        run: () => (onClose(), actions.newTask()),
      },
      {
        id: 'a-project',
        group: 'Actions',
        label: 'New project',
        icon: SquarePlus,
        run: () => (onClose(), actions.newProject()),
      },
      {
        id: 'a-update',
        group: 'Actions',
        label: 'Post status update',
        icon: MessageSquarePlus,
        run: () => (onClose(), actions.postUpdate()),
      },
      {
        id: 'a-metric',
        group: 'Actions',
        label: 'Log metric value',
        icon: Gauge,
        run: () => (onClose(), actions.logMetric()),
      },
      {
        id: 'a-import',
        group: 'Actions',
        label: 'Import from Excel or CSV',
        icon: Upload,
        run: go('/import'),
      },
      {
        id: 'a-keys',
        group: 'Actions',
        label: 'Keyboard shortcuts',
        detail: '?',
        icon: Keyboard,
        run: () => (onClose(), actions.showShortcuts()),
      },
    ]
    const views: Item[] = [...mainNav, { to: '/metrics', label: 'Metrics', icon: Gauge }, ...secondaryNav]
      .filter((n) => !('adminOnly' in n && n.adminOnly) || isAdmin(profile))
      .map((n) => ({
        id: `v-${n.to}`,
        group: 'Go to',
        label: n.label,
        icon: n.icon,
        run: go(n.to),
      }))

    if (!q.trim()) {
      out.push(...commands.slice(0, 4))
      out.push(
        ...live.slice(0, 5).map((p) => ({
          id: `p-${p.id}`,
          group: 'Projects',
          label: p.name,
          detail: p.phase,
          icon: FolderKanban,
          run: go(`/projects/${p.id}`),
        })),
      )
      out.push(...views)
      return out
    }

    out.push(
      ...rank(projects ?? [], q, (p) => `${p.name} ${p.client} ${p.sector} ${p.tags.join(' ')}`, PER_GROUP).map((p) => ({
        id: `p-${p.id}`,
        group: 'Projects',
        label: p.name,
        detail: p.archived ? 'Archived' : p.phase,
        icon: FolderKanban,
        run: go(`/projects/${p.id}`),
      })),
    )
    out.push(
      ...rank(tasks ?? [], q, (t) => t.title, PER_GROUP).map((t) => ({
        id: `t-${t.id}`,
        group: 'Tasks',
        label: t.title,
        detail: `${projectName(t.project_id)} · ${statusLabel(t.status)}`,
        icon: CheckSquare,
        run: go(`/projects/${t.project_id}/tasks?task=${t.id}`),
      })),
    )
    if (noteQuery === cleanForFilter(q)) {
      out.push(
        ...(notes ?? []).map((n) => ({
          id: `n-${n.id}`,
          group: 'Notes',
          label: n.title || 'Untitled note',
          detail: projectName(n.project_id),
          icon: FileText,
          run: go(`/projects/${n.project_id}/notes?note=${n.id}`),
        })),
      )
    }
    out.push(
      ...rank(contacts ?? [], q, (c) => `${c.name} ${c.organization} ${c.email}`, PER_GROUP).flatMap((c): Item[] => {
        const pid = c.project_id ?? links?.find((l) => l.contact_id === c.id)?.project_id
        const to = pid ? `/projects/${pid}/contacts` : isAdmin(profile) ? '/settings?tab=workspace' : null
        if (!to && !c.email) return []
        return [
          {
            id: `c-${c.id}`,
            group: 'Contacts',
            label: c.name,
            detail: [c.organization, pid ? projectName(pid) : 'Directory'].filter(Boolean).join(' · '),
            icon: BookUser,
            run: to ? go(to) : () => ((window.location.href = `mailto:${c.email}`), onClose()),
          },
        ]
      }),
    )
    out.push(...rank(commands, q, (c) => c.label, PER_GROUP))
    out.push(...rank(views, q, (v) => v.label, PER_GROUP))
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go/actions are stable enough for one open palette
  }, [mode, q, live, projects, tasks, metrics, contacts, links, notes, noteQuery, profile, projectName])

  const safeActive = Math.min(active, Math.max(0, items.length - 1))
  const activeItem = items[safeActive]

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [safeActive])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (items.length ? (Math.min(i, items.length - 1) + 1) % items.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (items.length ? (Math.min(i, items.length - 1) - 1 + items.length) % items.length : 0))
    } else if (e.key === 'Home') {
      setActive(0)
    } else if (e.key === 'End') {
      setActive(Math.max(0, items.length - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      activeItem?.run()
    }
  }

  const placeholder =
    mode === 'update'
      ? 'Which project? Type to filter'
      : mode === 'metric'
        ? 'Which metric? Type to filter'
        : 'Search projects, tasks, notes and contacts, or type a command'
  const title = mode === 'update' ? 'Post a status update' : mode === 'metric' ? 'Log a metric value' : 'Search and commands'

  return (
    <>
      <D.Title className="sr-only">{title}</D.Title>
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search aria-hidden="true" strokeWidth={1.5} className="size-5 shrink-0 text-muted" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeItem ? `${listId}-${activeItem.id}` : undefined}
          aria-label={title}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
        />
        <kbd className="hidden rounded-sm border border-border px-1.5 py-0.5 text-[11px] text-muted sm:inline">Esc</kbd>
      </div>
      <ul ref={listRef} id={listId} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto py-2">
        {items.map((item, i) => {
          const header = i === 0 || items[i - 1]!.group !== item.group ? item.group : null
          const Icon = item.icon
          return (
            <li key={item.id} role="presentation">
              {header ? (
                <p role="presentation" className="label-caps px-4 pt-3 pb-1">
                  {header}
                </p>
              ) : null}
              <div
                id={`${listId}-${item.id}`}
                role="option"
                aria-selected={i === safeActive}
                onMouseMove={() => i !== safeActive && setActive(i)}
                onClick={item.run}
                className={cn('mx-2 flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2 text-sm', i === safeActive ? 'bg-navy text-white' : 'text-ink')}
              >
                <Icon aria-hidden="true" strokeWidth={1.5} className={cn('size-4 shrink-0', i === safeActive ? 'text-white' : 'text-muted')} />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.detail ? (
                  <span className={cn('max-w-[45%] shrink-0 truncate text-[12px]', i === safeActive ? 'text-white/80' : 'text-muted')}>{item.detail}</span>
                ) : null}
                {i === safeActive ? <CornerDownLeft aria-hidden="true" strokeWidth={1.5} className="size-3.5 shrink-0 text-white/80" /> : null}
              </div>
            </li>
          )
        })}
        {!items.length ? (
          <li role="presentation" className="px-4 py-8 text-center text-sm text-muted">
            {mode === 'metric' && !metrics?.length
              ? 'No metrics yet. Add one on a project Overview or the Metrics page.'
              : 'Nothing matches. Try another word.'}
          </li>
        ) : null}
      </ul>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2 text-[12px] text-muted">
        <span>
          <kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> to move
        </span>
        <span>
          <kbd className="font-sans">Enter</kbd> to open
        </span>
        {mode === 'search' ? (
          <span className="ml-auto inline-flex items-center gap-1">
            <Plus aria-hidden="true" className="size-3" /> Tip: press N anywhere for a new task
          </span>
        ) : null}
      </p>
    </>
  )
}
