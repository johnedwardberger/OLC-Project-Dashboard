import { format, isValid, parse } from 'date-fns'
import { HEALTH_OPTIONS, type Health } from '@/lib/health'
import { PRIORITIES, TASK_STATUSES } from '@/features/tasks/logic'
import type { TaskPriority, TaskStatus } from '@/features/tasks/types'
import type { Person } from '@/features/people/usePeople'

export type Cell = string | number | boolean | Date | null | undefined
export type Grid = Cell[][]

export type ImportKind = 'projects' | 'tasks'

export interface FieldDef {
  key: string
  label: string
  required?: boolean
  /** Lower-case header names that match this field automatically. */
  aliases: string[]
}

export const PROJECT_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', required: true, aliases: ['name', 'project', 'project name', 'title', 'initiative', 'initiative name'] },
  {
    key: 'sector',
    label: 'Sector',
    aliases: ['sector', 'mission theme', 'main mission theme', 'theme', 'program', 'programme', 'portfolio', 'area', 'focus area', 'group', 'workstream'],
  },
  { key: 'description', label: 'Description', aliases: ['description', 'details', 'summary', 'notes'] },
  { key: 'client', label: 'Client', aliases: ['client', 'customer', 'department', 'sponsor'] },
  { key: 'phase', label: 'Phase', aliases: ['phase', 'stage'] },
  { key: 'health', label: 'Health', aliases: ['health', 'status', 'rag', 'rag status'] },
  { key: 'lead', label: 'Lead', aliases: ['lead', 'primary contact', 'owner', 'project lead', 'manager', 'project manager', 'pm'] },
  { key: 'start_date', label: 'Start date', aliases: ['start', 'start date', 'begin', 'begins', 'kickoff'] },
  { key: 'target_date', label: 'Target date', aliases: ['target', 'target date', 'end', 'end date', 'due', 'due date', 'deadline', 'finish'] },
  { key: 'tags', label: 'Tags', aliases: ['tags', 'tag', 'labels', 'category', 'categories'] },
]

export const TASK_FIELDS: FieldDef[] = [
  { key: 'title', label: 'Title', required: true, aliases: ['title', 'task', 'task name', 'name', 'summary'] },
  { key: 'description', label: 'Description', aliases: ['description', 'details', 'notes'] },
  { key: 'status', label: 'Status', aliases: ['status', 'state'] },
  { key: 'priority', label: 'Priority', aliases: ['priority', 'importance'] },
  { key: 'assignee', label: 'Assignee', aliases: ['assignee', 'assigned to', 'owner', 'who', 'responsible'] },
  { key: 'start_date', label: 'Start date', aliases: ['start', 'start date', 'begin'] },
  { key: 'due_date', label: 'Due date', aliases: ['due', 'due date', 'deadline', 'end', 'end date', 'finish'] },
]

export const fieldsFor = (kind: ImportKind) => (kind === 'projects' ? PROJECT_FIELDS : TASK_FIELDS)

/** Column index -> field key, or null to ignore the column. */
export type Mapping = (string | null)[]

const norm = (s: string) => s.toLowerCase().replace(/[_\-.:]+/g, ' ').replace(/\s+/g, ' ').trim()

export function cellText(c: Cell): string {
  if (c === null || c === undefined) return ''
  if (c instanceof Date) return isValid(c) ? format(c, 'yyyy-MM-dd') : ''
  return String(c).trim()
}

/** Header names for each column; blank headers become "Column 3" and so on. */
export function headersOf(grid: Grid): string[] {
  const first = grid[0] ?? []
  const width = Math.max(0, ...grid.slice(0, 50).map((r) => r.length))
  return Array.from({ length: width }, (_, i) => cellText(first[i]) || `Column ${i + 1}`)
}

/** Data rows (after the header), dropping rows that are completely empty. */
export function dataRows(grid: Grid): Cell[][] {
  return grid.slice(1).filter((r) => r.some((c) => cellText(c) !== ''))
}

/** Match each header to a field by name. A field is used at most once; the first matching column wins. */
export function autoMap(headers: string[], fields: FieldDef[]): Mapping {
  const used = new Set<string>()
  return headers.map((h) => {
    const n = norm(h)
    const f = fields.find((f) => !used.has(f.key) && (norm(f.label) === n || f.aliases.includes(n)))
    if (!f) return null
    used.add(f.key)
    return f.key
  })
}

/** Problems with the mapping itself, such as a required field with no column. */
export function mappingProblems(mapping: Mapping, fields: FieldDef[]): string[] {
  const out: string[] = []
  for (const f of fields.filter((f) => f.required)) {
    if (!mapping.includes(f.key)) out.push(`Choose the column that holds the ${f.label.toLowerCase()}.`)
  }
  const seen = new Set<string>()
  for (const k of mapping) {
    if (!k) continue
    if (seen.has(k)) out.push(`${fields.find((f) => f.key === k)?.label ?? k} is chosen for more than one column.`)
    seen.add(k)
  }
  return out
}

const DATE_FORMATS = ['yyyy-MM-dd', 'M/d/yyyy', 'M/d/yy', 'M-d-yyyy', 'MMM d, yyyy', 'MMM d yyyy', 'MMMM d, yyyy', 'MMMM d yyyy', 'd MMM yyyy', 'd MMMM yyyy', 'yyyy/MM/dd']

/** Excel's day 0 is 1899-12-30 (allowing for its 1900 leap-year quirk). */
function fromExcelSerial(n: number): Date | null {
  if (!Number.isFinite(n) || n < 1 || n > 2958465) return null
  const ms = Math.round((n - 25569) * 86400 * 1000)
  const d = new Date(ms)
  // Use the UTC calendar day so the date doesn't move with the time zone.
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

/**
 * A date cell as yyyy-MM-dd. Empty gives null; something unreadable gives undefined.
 * Accepts real dates from Excel, Excel serial numbers and the common US and ISO text formats.
 */
export function parseDateCell(c: Cell): string | null | undefined {
  if (c === null || c === undefined || c === '') return null
  if (c instanceof Date) {
    if (!isValid(c)) return undefined
    // Spreadsheet dates come through at UTC midnight.
    return format(new Date(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate()), 'yyyy-MM-dd')
  }
  if (typeof c === 'number') {
    const d = fromExcelSerial(c)
    return d ? format(d, 'yyyy-MM-dd') : undefined
  }
  const text = String(c).trim()
  if (!text) return null
  // ISO timestamps: keep the date part.
  const iso = /^(\d{4}-\d{2}-\d{2})T/.exec(text)
  const candidate = iso ? iso[1]! : text
  for (const f of DATE_FORMATS) {
    const d = parse(candidate, f, new Date(2000, 0, 1))
    if (isValid(d) && d.getFullYear() >= 1900 && d.getFullYear() <= 2200) return format(d, 'yyyy-MM-dd')
  }
  return undefined
}

function matchOption<T extends string>(text: string, options: { value: T; label: string }[], extra: Record<string, T> = {}): T | undefined {
  const n = norm(text)
  if (!n) return undefined
  return options.find((o) => norm(o.label) === n || norm(o.value) === n)?.value ?? extra[n]
}

const HEALTH_EXTRA: Record<string, Health> = { green: 'on_track', g: 'on_track', ok: 'on_track', amber: 'at_risk', yellow: 'at_risk', a: 'at_risk', y: 'at_risk', red: 'off_track', r: 'off_track' }
const STATUS_EXTRA: Record<string, TaskStatus> = { 'to do': 'todo', open: 'todo', 'not started': 'todo', new: 'todo', 'in progress': 'doing', started: 'doing', active: 'doing', 'on hold': 'blocked', waiting: 'blocked', complete: 'done', completed: 'done', closed: 'done', finished: 'done' }
const PRIORITY_EXTRA: Record<string, TaskPriority> = { medium: 'med', normal: 'med', m: 'med', h: 'high', urgent: 'high', critical: 'high', l: 'low' }

/** Find a person by display name or email, ignoring case. Deactivated people still match. */
export function matchPerson(text: string, people: Person[]): Person | undefined {
  const n = norm(text)
  if (!n) return undefined
  return people.find((p) => norm(p.email) === n || norm(p.display_name) === n)
}

export function splitTags(text: string): string[] {
  const out: string[] = []
  for (const t of text.split(/[,;|]/)) {
    const v = t.trim()
    if (v && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v)
  }
  return out
}

export interface RowIssue {
  field: string
  message: string
  /** An error skips the row; a warning imports it with a fallback. */
  level: 'error' | 'warning'
}

export interface PreparedRow<T> {
  /** 1-based row number in the sheet, counting the header as row 1. */
  line: number
  values: Record<string, string>
  record: T | null
  issues: RowIssue[]
}

export interface ProjectRecord {
  name: string
  description: string
  client: string
  sector: string
  phase: string
  health: Health
  lead: string | null
  start_date: string | null
  target_date: string | null
  tags: string[]
}

export interface TaskRecord {
  project_id: string
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  assignee: string | null
  start_date: string | null
  due_date: string | null
}

interface Context {
  people: Person[]
}

function pick(row: Cell[], mapping: Mapping): { values: Record<string, string>; raw: Record<string, Cell> } {
  const values: Record<string, string> = {}
  const raw: Record<string, Cell> = {}
  mapping.forEach((key, i) => {
    if (!key) return
    raw[key] = row[i]
    values[key] = cellText(row[i])
  })
  return { values, raw }
}

function dates(raw: Record<string, Cell>, values: Record<string, string>, startKey: string, endKey: string, issues: RowIssue[], labels: [string, string]) {
  const start = parseDateCell(raw[startKey])
  const end = parseDateCell(raw[endKey])
  if (start === undefined) issues.push({ field: startKey, level: 'warning', message: `“${values[startKey]}” isn't a date, so the ${labels[0]} is left blank.` })
  if (end === undefined) issues.push({ field: endKey, level: 'warning', message: `“${values[endKey]}” isn't a date, so the ${labels[1]} is left blank.` })
  const s = start ?? null
  const e = end ?? null
  if (s && e && e < s) {
    issues.push({ field: endKey, level: 'error', message: `The ${labels[1]} is before the ${labels[0]}.` })
  }
  return { start: s, end: e }
}

/**
 * A row that only names a sector, with nothing else filled in, is a heading: the projects under it
 * belong to that sector until the next heading. This is how a sheet often nests projects, for example
 *
 *   Main Mission Theme          | Initiative
 *   International Partnerships  |
 *                               | India
 *                               | Cambridge
 */
function isSectorHeading(values: Record<string, string>): boolean {
  return Boolean(values.sector) && Object.entries(values).every(([k, v]) => k === 'sector' || v === '')
}

export function prepareProjects(rows: Cell[][], mapping: Mapping, ctx: Context & { phases: string[]; defaultPhase: string }): PreparedRow<ProjectRecord>[] {
  let heading = ''
  const out: PreparedRow<ProjectRecord>[] = []
  rows.forEach((row, i) => {
    const { values, raw } = pick(row, mapping)
    if (isSectorHeading(values)) {
      heading = values.sector!
      return
    }
    const issues: RowIssue[] = []
    const sector = values.sector || heading
    if (sector.length > 120) issues.push({ field: 'sector', level: 'error', message: 'The sector is longer than 120 characters.' })
    const name = values.name ?? ''
    if (!name) issues.push({ field: 'name', level: 'error', message: 'The name is empty.' })
    if (name.length > 120) issues.push({ field: 'name', level: 'error', message: 'The name is longer than 120 characters.' })

    let phase = ctx.defaultPhase
    if (values.phase) {
      const found = ctx.phases.find((p) => norm(p) === norm(values.phase!))
      if (found) phase = found
      else issues.push({ field: 'phase', level: 'warning', message: `Unknown phase “${values.phase}”, so it becomes ${ctx.defaultPhase}.` })
    }

    let health: Health = 'on_track'
    if (values.health) {
      const h = matchOption(values.health, HEALTH_OPTIONS, HEALTH_EXTRA)
      if (h) health = h
      else issues.push({ field: 'health', level: 'warning', message: `Unknown health “${values.health}”, so it becomes On track.` })
    }

    let lead: string | null = null
    if (values.lead) {
      const p = matchPerson(values.lead, ctx.people)
      if (p) lead = p.id
      else issues.push({ field: 'lead', level: 'warning', message: `No user named “${values.lead}”, so the lead is left empty.` })
    }

    const d = dates(raw, values, 'start_date', 'target_date', issues, ['start date', 'target date'])
    const record: ProjectRecord = {
      name,
      description: values.description ?? '',
      client: values.client ?? '',
      sector,
      phase,
      health,
      lead,
      start_date: d.start,
      target_date: d.end,
      tags: values.tags ? splitTags(values.tags) : [],
    }
    if (!values.sector && heading) values.sector = heading
    out.push({ line: i + 2, values, issues, record: issues.some((x) => x.level === 'error') ? null : record })
  })
  return out
}

export function prepareTasks(rows: Cell[][], mapping: Mapping, ctx: Context & { projectId: string }): PreparedRow<TaskRecord>[] {
  return rows.map((row, i) => {
    const { values, raw } = pick(row, mapping)
    const issues: RowIssue[] = []
    const title = values.title ?? ''
    if (!title) issues.push({ field: 'title', level: 'error', message: 'The title is empty.' })
    if (title.length > 300) issues.push({ field: 'title', level: 'error', message: 'The title is longer than 300 characters.' })

    let status: TaskStatus = 'todo'
    if (values.status) {
      const s = matchOption(values.status, TASK_STATUSES, STATUS_EXTRA)
      if (s) status = s
      else issues.push({ field: 'status', level: 'warning', message: `Unknown status “${values.status}”, so it becomes To do.` })
    }
    let priority: TaskPriority = 'med'
    if (values.priority) {
      const p = matchOption(values.priority, PRIORITIES, PRIORITY_EXTRA)
      if (p) priority = p
      else issues.push({ field: 'priority', level: 'warning', message: `Unknown priority “${values.priority}”, so it becomes Medium.` })
    }
    let assignee: string | null = null
    if (values.assignee) {
      const p = matchPerson(values.assignee, ctx.people)
      if (p) assignee = p.id
      else issues.push({ field: 'assignee', level: 'warning', message: `No user named “${values.assignee}”, so it is left unassigned.` })
    }
    const d = dates(raw, values, 'start_date', 'due_date', issues, ['start date', 'due date'])
    const record: TaskRecord = {
      project_id: ctx.projectId,
      title,
      description: values.description ?? '',
      status,
      priority,
      assignee,
      start_date: d.start,
      due_date: d.end,
    }
    return { line: i + 2, values, issues, record: issues.some((x) => x.level === 'error') ? null : record }
  })
}

export const MAX_IMPORT_ROWS = 2000
