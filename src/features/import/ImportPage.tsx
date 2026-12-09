import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Check, FileSpreadsheet, XCircle } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { DropZone } from '@/components/DropZone'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Alert } from '@/components/ui/alert'
import { cn } from '@/lib/utils'
import { supabase } from '@/lib/supabase'
import { friendlyDbError } from '@/features/projects/api'
import { projectKeys, useProjects } from '@/features/projects/hooks'
import { taskKeys, useTasks } from '@/features/tasks/hooks'
import { usePeople } from '@/features/people/usePeople'
import { phaseOptions, useAppSettings } from '@/features/settings/useAppSettings'
import {
  autoMap,
  dataRows,
  fieldsFor,
  headersOf,
  mappingProblems,
  MAX_IMPORT_ROWS,
  prepareProjects,
  prepareTasks,
  type ImportKind,
  type Mapping,
  type PreparedRow,
} from './logic'
import { ACCEPT, MAX_IMPORT_FILE_MB, readSpreadsheet, type Sheet } from './readFile'

type Step = 'file' | 'map' | 'preview' | 'done'
const STEPS: { id: Step; label: string }[] = [
  { id: 'file', label: 'Choose file' },
  { id: 'map', label: 'Match columns' },
  { id: 'preview', label: 'Check and import' },
]

interface Result {
  created: number
  skipped: PreparedRow<unknown>[]
  error: string | null
}

const BATCH = 100
const PREVIEW_LIMIT = 300

export default function ImportPage() {
  const [params, setParams] = useSearchParams()
  const kind: ImportKind = params.get('type') === 'tasks' ? 'tasks' : 'projects'
  const projectId = params.get('project') ?? ''
  const { data: projects } = useProjects()
  const { data: people } = usePeople()
  const { data: settings } = useAppSettings()
  const { data: existingTasks } = useTasks(kind === 'tasks' && projectId ? projectId : null)
  const qc = useQueryClient()

  const [step, setStep] = useState<Step>('file')
  const [fileName, setFileName] = useState('')
  const [sheets, setSheets] = useState<Sheet[]>([])
  const [sheetIndex, setSheetIndex] = useState(0)
  const [mapping, setMapping] = useState<Mapping>([])
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState<string | null>(null)
  const [onlyProblems, setOnlyProblems] = useState(false)
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  const phases = useMemo(() => phaseOptions(settings), [settings])
  const [fallbackPhase, setFallbackPhase] = useState('')
  const defaultPhase = fallbackPhase || phases[0] || 'Planning'
  const fields = fieldsFor(kind)
  const liveProjects = (projects ?? []).filter((p) => !p.archived)
  const target = projects?.find((p) => p.id === projectId)

  const sheet = sheets[sheetIndex]
  const headers = useMemo(() => (sheet ? headersOf(sheet.grid) : []), [sheet])
  const rows = useMemo(() => (sheet ? dataRows(sheet.grid) : []), [sheet])
  const problems = mappingProblems(mapping, fields)

  const prepared = useMemo<PreparedRow<unknown>[]>(() => {
    if (step !== 'preview' && step !== 'done') return []
    const slice = rows.slice(0, MAX_IMPORT_ROWS)
    return kind === 'projects'
      ? prepareProjects(slice, mapping, { people: people ?? [], phases, defaultPhase })
      : prepareTasks(slice, mapping, { people: people ?? [], projectId })
  }, [step, rows, kind, mapping, people, phases, defaultPhase, projectId])
  const ready = prepared.filter((r) => r.record)
  const skipped = prepared.filter((r) => !r.record)
  const warned = ready.filter((r) => r.issues.length)
  const noun = kind === 'projects' ? 'project' : 'task'
  const plural = (n: number) => `${n} ${noun}${n === 1 ? '' : 's'}`

  const setKind = (k: ImportKind) => {
    const next = new URLSearchParams(params)
    next.set('type', k)
    if (k === 'projects') next.delete('project')
    setParams(next, { replace: true })
    if (sheet) setMapping(autoMap(headers, fieldsFor(k)))
  }
  const setProject = (id: string) => {
    const next = new URLSearchParams(params)
    if (id) next.set('project', id)
    else next.delete('project')
    setParams(next, { replace: true })
  }

  async function onFiles(files: FileList) {
    const file = files[0]
    if (!file) return
    setReadError(null)
    setReading(true)
    try {
      const read = (await readSpreadsheet(file)).filter((s) => s.grid.length > 0)
      if (!read.length) throw new Error('The file has no rows.')
      const first = Math.max(0, read.findIndex((s) => dataRows(s.grid).length > 0))
      setSheets(read)
      setSheetIndex(first)
      setMapping(autoMap(headersOf(read[first]!.grid), fields))
      setFileName(file.name)
    } catch (e) {
      setSheets([])
      setFileName('')
      setReadError(e instanceof Error ? e.message : 'The file could not be read.')
    } finally {
      setReading(false)
    }
  }

  function chooseSheet(i: number) {
    setSheetIndex(i)
    const s = sheets[i]
    if (s) setMapping(autoMap(headersOf(s.grid), fields))
  }

  async function runImport() {
    const records = ready.map((r) => r.record as Record<string, unknown>)
    setImporting({ done: 0, total: records.length })
    let created = 0
    let error: string | null = null
    // Tasks go after the project's existing ones, in file order.
    const base = Math.max(0, ...(existingTasks ?? []).map((t) => t.sort_order))
    for (let i = 0; i < records.length; i += BATCH) {
      let batch = records.slice(i, i + BATCH)
      if (kind === 'tasks') batch = batch.map((r, j) => ({ ...r, sort_order: base + (i + j + 1) * 1000 }))
      const { error: e } = await supabase.from(kind).insert(batch)
      if (e) {
        error = friendlyDbError(e).message
        break
      }
      created += batch.length
      setImporting({ done: created, total: records.length })
    }
    void qc.invalidateQueries({ queryKey: kind === 'projects' ? projectKeys.all : taskKeys.all })
    void qc.invalidateQueries({ queryKey: ['activity'] })
    setImporting(null)
    setResult({ created, skipped, error })
    setStep('done')
  }

  function restart() {
    setStep('file')
    setSheets([])
    setFileName('')
    setMapping([])
    setResult(null)
    setOnlyProblems(false)
  }

  const canLeaveFile = Boolean(sheet && rows.length && (kind === 'projects' || projectId))
  const title = kind === 'projects' ? 'Import projects' : 'Import tasks'

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageHeader
        title={title}
        subtitle="Bring in rows from an Excel or CSV file. Importing only adds new items; it never changes or deletes what's already here."
      />

      {step !== 'done' ? (
        <ol className="flex flex-wrap items-center gap-x-6 gap-y-2" aria-label="Import steps">
          {STEPS.map((s, i) => {
            const at = STEPS.findIndex((x) => x.id === step)
            const state = i < at ? 'done' : i === at ? 'current' : 'todo'
            return (
              <li key={s.id} aria-current={state === 'current' ? 'step' : undefined} className="flex items-center gap-2 text-sm">
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full border text-[12px] font-semibold',
                    state === 'current' && 'border-navy bg-navy text-white',
                    state === 'done' && 'border-navy text-navy',
                    state === 'todo' && 'border-border text-muted',
                  )}
                >
                  {state === 'done' ? <Check aria-hidden="true" className="size-3.5" /> : i + 1}
                </span>
                <span className={state === 'todo' ? 'text-muted' : 'font-semibold text-ink'}>{s.label}</span>
                {state === 'done' ? <span className="sr-only">(done)</span> : null}
              </li>
            )
          })}
        </ol>
      ) : null}

      {step === 'file' ? (
        <section aria-label="Choose file" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">
              What are you importing?
              <Select value={kind} onChange={(e) => setKind(e.target.value as ImportKind)} wrapperClassName="min-w-52">
                <option value="projects">Projects</option>
                <option value="tasks">Tasks into a project</option>
              </Select>
            </label>
            {kind === 'tasks' ? (
              <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">
                Project
                <Select value={projectId} onChange={(e) => setProject(e.target.value)} wrapperClassName="w-full min-w-64 sm:w-auto">
                  <option value="">Choose a project</option>
                  {liveProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </label>
            ) : null}
          </div>

          <DropZone
            onFiles={(f) => void onFiles(f)}
            accept={ACCEPT}
            hint={`Excel (.xlsx) or CSV, up to ${MAX_IMPORT_FILE_MB} MB. The first row should hold the column names.`}
          />
          {reading ? <p className="text-sm text-muted" role="status">Reading the file…</p> : null}
          {readError ? <Alert tone="error">{readError}</Alert> : null}

          {sheet ? (
            <div className="flex flex-col gap-3 rounded border border-border bg-surface px-5 py-4">
              <p className="flex items-center gap-2 text-sm text-ink">
                <FileSpreadsheet aria-hidden="true" strokeWidth={1.5} className="size-5 text-muted" />
                <span className="font-semibold">{fileName}</span>
                <span className="text-muted">
                  · {rows.length} {rows.length === 1 ? 'row' : 'rows'} · {headers.length} columns
                </span>
              </p>
              {sheets.length > 1 ? (
                <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">
                  Sheet
                  <Select value={String(sheetIndex)} onChange={(e) => chooseSheet(Number(e.target.value))} wrapperClassName="w-full max-w-72">
                    {sheets.map((s, i) => (
                      <option key={i} value={i}>
                        {s.name} ({dataRows(s.grid).length} rows)
                      </option>
                    ))}
                  </Select>
                </label>
              ) : null}
              {!rows.length ? <Alert tone="error">This sheet has a header row but no data. Choose another sheet or file.</Alert> : null}
              {rows.length > MAX_IMPORT_ROWS ? (
                <Alert>
                  Only the first {MAX_IMPORT_ROWS.toLocaleString()} rows are imported at a time. Split the file to import the rest.
                </Alert>
              ) : null}
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button disabled={!canLeaveFile} onClick={() => setStep('map')}>
              Next: match columns
            </Button>
          </div>
        </section>
      ) : null}

      {step === 'map' ? (
        <section aria-labelledby="map-heading" className="flex flex-col gap-4">
          <div>
            <h2 id="map-heading" className="font-serif text-lg font-bold">
              Match your columns
            </h2>
            <p className="text-sm text-muted">
              Columns with familiar names are matched for you. Choose Ignore for anything you don't want to bring in.
            </p>
          </div>
          <div className="overflow-x-auto rounded border border-border bg-surface">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th scope="col" className="label-caps px-4 py-2.5">
                    Column in your file
                  </th>
                  <th scope="col" className="label-caps px-4 py-2.5">
                    Sample values
                  </th>
                  <th scope="col" className="label-caps px-4 py-2.5">
                    Import as
                  </th>
                </tr>
              </thead>
              <tbody>
                {headers.map((h, i) => {
                  const samples = rows
                    .map((r) => r[i])
                    .filter((c) => c !== null && c !== undefined && String(c).trim() !== '')
                    .slice(0, 3)
                    .map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : String(c)))
                  return (
                    <tr key={i} className="border-b border-border last:border-0">
                      <th scope="row" className="px-4 py-2.5 text-left font-semibold text-ink">
                        {h}
                      </th>
                      <td className="max-w-72 truncate px-4 py-2.5 text-muted" title={samples.join(', ')}>
                        {samples.length ? samples.join(', ') : 'Empty'}
                      </td>
                      <td className="px-4 py-2">
                        <Select
                          size="sm"
                          aria-label={`Import “${h}” as`}
                          value={mapping[i] ?? ''}
                          onChange={(e) => setMapping((m) => headers.map((_, j) => (j === i ? e.target.value || null : (m[j] ?? null))))}
                          className={cn('h-9 min-w-44', !mapping[i] && 'text-muted')}
                        >
                          <option value="">Ignore</option>
                          {fields.map((f) => (
                            <option key={f.key} value={f.key}>
                              {f.label}
                              {f.required ? ' (required)' : ''}
                            </option>
                          ))}
                        </Select>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {kind === 'projects' && mapping.includes('phase') ? (
            <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">
              Phases that don't match yours become
              <Select value={defaultPhase} onChange={(e) => setFallbackPhase(e.target.value)} wrapperClassName="w-56">
                {phases.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}

          {problems.length ? (
            <Alert tone="error">
              <ul className="flex flex-col gap-0.5">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </Alert>
          ) : null}

          <div className="flex justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep('file')}>
              <ArrowLeft aria-hidden="true" strokeWidth={1.5} /> Back
            </Button>
            <Button disabled={problems.length > 0} onClick={() => setStep('preview')}>
              Next: check rows
            </Button>
          </div>
        </section>
      ) : null}

      {step === 'preview' ? (
        <section aria-labelledby="preview-heading" className="flex flex-col gap-4">
          <div>
            <h2 id="preview-heading" className="font-serif text-lg font-bold">
              Check the rows
            </h2>
            <p className="text-sm text-muted">
              {kind === 'tasks' && target ? `Tasks will be added to ${target.name}. ` : ''}
              Rows marked in red are skipped. Rows marked in amber are imported with the change described.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm" role="status">
            <span className="inline-flex items-center gap-1.5 font-semibold text-on-track">
              <Check aria-hidden="true" className="size-4" /> {plural(ready.length)} ready
            </span>
            {warned.length ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-at-risk">
                <AlertTriangle aria-hidden="true" strokeWidth={1.75} className="size-4" /> {warned.length} with changes
              </span>
            ) : null}
            {skipped.length ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-off-track">
                <XCircle aria-hidden="true" strokeWidth={1.75} className="size-4" /> {skipped.length} will be skipped
              </span>
            ) : null}
            {warned.length || skipped.length ? (
              <label className="ml-auto inline-flex items-center gap-2 text-ink">
                <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} className="size-4 accent-navy" />
                Show only rows with problems
              </label>
            ) : null}
          </div>

          <PreviewTable rows={onlyProblems ? prepared.filter((r) => r.issues.length) : prepared} mapping={mapping} headers={headers} fields={fields} />

          <div className="flex justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep('map')} disabled={Boolean(importing)}>
              <ArrowLeft aria-hidden="true" strokeWidth={1.5} /> Back
            </Button>
            <Button disabled={!ready.length || Boolean(importing)} onClick={() => void runImport()}>
              {importing ? `Importing ${importing.done} of ${importing.total}…` : `Import ${plural(ready.length)}`}
            </Button>
          </div>
        </section>
      ) : null}

      {step === 'done' && result ? (
        <section aria-labelledby="done-heading" className="flex flex-col gap-4">
          <h2 id="done-heading" className="font-serif text-lg font-bold">
            Import finished
          </h2>
          <Alert tone={result.error ? 'error' : 'success'}>
            {result.created ? `Created ${plural(result.created)}` : `No ${noun}s were created`}
            {result.skipped.length ? `, skipped ${result.skipped.length} ${result.skipped.length === 1 ? 'row' : 'rows'}` : ''}.
            {result.error ? ` The import stopped early: ${result.error}` : ''}
          </Alert>
          {result.skipped.length ? (
            <div className="flex flex-col gap-2">
              <p className="label-caps">Skipped rows</p>
              <ul className="flex flex-col gap-1 text-sm text-ink">
                {result.skipped.slice(0, 50).map((r) => (
                  <li key={r.line}>
                    Row {r.line}: {r.issues.filter((x) => x.level === 'error').map((x) => x.message).join(' ')}
                  </li>
                ))}
                {result.skipped.length > 50 ? <li className="text-muted">And {result.skipped.length - 50} more.</li> : null}
              </ul>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link to={kind === 'projects' ? '/projects' : `/projects/${projectId}/tasks`}>
                {kind === 'projects' ? 'Go to Projects' : `Go to ${target?.name ?? 'the project'}`}
              </Link>
            </Button>
            <Button variant="secondary" onClick={restart}>
              Import another file
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  )
}

function PreviewTable({
  rows,
  mapping,
  headers,
  fields,
}: {
  rows: PreparedRow<unknown>[]
  mapping: Mapping
  headers: string[]
  fields: ReturnType<typeof fieldsFor>
}) {
  const cols = fields.filter((f) => mapping.includes(f.key))
  const shown = rows.slice(0, PREVIEW_LIMIT)
  return (
    <div className="flex flex-col gap-2">
      <div className="max-h-[60vh] overflow-auto rounded border border-border bg-surface">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Rows to import, with any problems</caption>
          <thead className="sticky top-0 bg-surface">
            <tr className="border-b border-border text-left">
              <th scope="col" className="label-caps px-3 py-2">
                Row
              </th>
              <th scope="col" className="label-caps px-3 py-2">
                Problems
              </th>
              {cols.map((f) => (
                <th key={f.key} scope="col" className="label-caps px-3 py-2" title={`From “${headers[mapping.indexOf(f.key)] ?? ''}”`}>
                  {f.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const level = (key: string) => r.issues.find((x) => x.field === key)?.level
              return (
                <tr key={r.line} className={cn('border-b border-border align-top last:border-0', !r.record && 'bg-off-track-tint/60')}>
                  <td className="px-3 py-2 text-muted tabular-nums">{r.line}</td>
                  <td className="min-w-64 max-w-80 px-3 py-2">
                    {r.issues.length ? (
                      <ul className="flex flex-col gap-0.5 text-[13px]">
                        {r.issues.map((x, i) => (
                          <li key={i} className={x.level === 'error' ? 'text-off-track' : 'text-at-risk'}>
                            <span className="sr-only">{x.level === 'error' ? 'Skipped: ' : 'Changed: '}</span>
                            {x.message}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-muted">None</span>
                    )}
                  </td>
                  {cols.map((f) => {
                    const l = level(f.key)
                    return (
                      <td
                        key={f.key}
                        className={cn(
                          'max-w-56 truncate px-3 py-2 text-ink',
                          l === 'error' && 'font-semibold text-off-track',
                          l === 'warning' && 'bg-at-risk-tint text-at-risk',
                        )}
                        title={r.values[f.key]}
                      >
                        {r.values[f.key] || <span className="text-muted">·</span>}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {rows.length > shown.length ? (
        <p className="text-[13px] text-muted">
          Showing the first {PREVIEW_LIMIT} of {rows.length} rows. The rest are checked the same way.
        </p>
      ) : null}
    </div>
  )
}
