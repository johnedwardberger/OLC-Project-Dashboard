import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, FileSpreadsheet, XCircle } from 'lucide-react'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { DropZone } from '@/components/DropZone'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Alert } from '@/components/ui/alert'
import { cn } from '@/lib/utils'
import { supabase } from '@/lib/supabase'
import { friendlyDbError } from '@/features/projects/api'
import { cellText, headersOf, MAX_IMPORT_ROWS, type Mapping } from '@/features/import/logic'
import { MAX_IMPORT_FILE_MB, readSpreadsheet, type Sheet } from '@/features/import/readFile'
import {
  checkContactMapping,
  CONTACT_FIELDS,
  contactSheetRows,
  guessContactMapping,
  importSummary,
  plural,
  prepareContacts,
  type PreparedContact,
} from './import-logic'

type Step = 'file' | 'map' | 'preview' | 'done'

const ACCEPT = '.xlsx,.xls,.csv'
const BATCH = 100
const PREVIEW_LIMIT = 300

interface Result {
  imported: number
  duplicates: PreparedContact[]
  errors: PreparedContact[]
}

/**
 * Add contacts to the directory from an Excel or CSV file: choose a file, match its columns to
 * contact fields, check the rows, then import. Only adds contacts; existing ones are never changed.
 */
export function ContactsImportDialog({ open, onOpenChange, existingEmails }: { open: boolean; onOpenChange: (o: boolean) => void; existingEmails: string[] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Upload contacts from Excel"
        description="Contacts in the file are added to the directory. Existing contacts are never changed."
        className="max-w-4xl"
      >
        {open ? <ImportSteps existingEmails={existingEmails} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function ImportSteps({ existingEmails, onClose }: { existingEmails: string[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [step, setStep] = useState<Step>('file')
  const [fileName, setFileName] = useState('')
  const [sheets, setSheets] = useState<Sheet[]>([])
  const [sheetIndex, setSheetIndex] = useState(0)
  const [mapping, setMapping] = useState<Mapping>([])
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState<string | null>(null)
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  const sheet = sheets[sheetIndex]
  const headers = useMemo(() => (sheet ? headersOf(sheet.grid) : []), [sheet])
  const rows = useMemo(() => (sheet ? contactSheetRows(sheet.grid) : []), [sheet])
  const check = checkContactMapping(mapping, headers)
  const prepared = useMemo(
    () => (step === 'preview' ? prepareContacts(rows.slice(0, MAX_IMPORT_ROWS), mapping, existingEmails) : []),
    [step, rows, mapping, existingEmails],
  )
  const ready = prepared.filter((r) => r.status === 'ready')
  const duplicates = prepared.filter((r) => r.status === 'duplicate')
  const errors = prepared.filter((r) => r.status === 'error')

  async function onFiles(files: FileList) {
    const file = files[0]
    if (!file) return
    setReadError(null)
    setReading(true)
    try {
      const read = (await readSpreadsheet(file)).filter((s) => s.grid.length > 0)
      if (!read.length) throw new Error('The file has no rows.')
      const first = Math.max(0, read.findIndex((s) => contactSheetRows(s.grid).length > 0))
      setSheets(read)
      setSheetIndex(first)
      setMapping(guessContactMapping(headersOf(read[first]!.grid)))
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
    if (s) setMapping(guessContactMapping(headersOf(s.grid)))
  }

  async function runImport() {
    const toInsert = ready
    const failed: PreparedContact[] = []
    let imported = 0
    setImporting({ done: 0, total: toInsert.length })
    for (let i = 0; i < toInsert.length; i += BATCH) {
      const batch = toInsert.slice(i, i + BATCH)
      const { error } = await supabase.from('contacts').insert(batch.map((r) => r.record!))
      if (error) {
        const message = `Couldn't be saved: ${friendlyDbError(error).message}`
        failed.push(...batch.map((r) => ({ ...r, status: 'error' as const, reasons: [message], record: null })))
      } else {
        imported += batch.length
      }
      setImporting({ done: i + batch.length, total: toInsert.length })
    }
    void qc.invalidateQueries({ queryKey: ['tool', 'contacts'] })
    setImporting(null)
    setResult({ imported, duplicates, errors: [...errors, ...failed].sort((a, b) => a.line - b.line) })
    setStep('done')
  }

  if (step === 'file') {
    return (
      <div className="flex flex-col gap-4">
        <DropZone
          onFiles={(f) => void onFiles(f)}
          accept={ACCEPT}
          hint={`Excel (.xlsx) or CSV, up to ${MAX_IMPORT_FILE_MB} MB. The first row should hold the column names.`}
        />
        {reading ? (
          <p className="text-sm text-muted" role="status">
            Reading the file…
          </p>
        ) : null}
        {readError ? <Alert tone="error">{readError}</Alert> : null}
        {sheet ? (
          <div className="flex flex-col gap-3 rounded border border-border bg-surface px-5 py-4">
            <p className="flex items-center gap-2 text-sm text-ink">
              <FileSpreadsheet aria-hidden="true" strokeWidth={1.5} className="size-5 text-muted" />
              <span className="font-semibold">{fileName}</span>
              <span className="text-muted">
                · {plural(rows.length, 'row')} · {plural(headers.length, 'column')}
              </span>
            </p>
            {sheets.length > 1 ? (
              <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">
                Sheet
                <Select value={String(sheetIndex)} onChange={(e) => chooseSheet(Number(e.target.value))} wrapperClassName="w-full max-w-72">
                  {sheets.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name} ({plural(contactSheetRows(s.grid).length, 'row')})
                    </option>
                  ))}
                </Select>
              </label>
            ) : null}
            {!rows.length ? <Alert tone="error">This sheet has a header row but no data. Choose another sheet or file.</Alert> : null}
            {rows.length > MAX_IMPORT_ROWS ? (
              <Alert>Only the first {MAX_IMPORT_ROWS.toLocaleString()} rows are imported at a time. Split the file to import the rest.</Alert>
            ) : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!sheet || !rows.length} onClick={() => setStep('map')}>
            Next: match columns
          </Button>
        </DialogFooter>
      </div>
    )
  }

  if (step === 'map') {
    const blocked = check.duplicates.length > 0 || check.missing.length > 0
    const dupFields = new Set(check.duplicates.map((d) => d.field))
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Each column is matched to a contact field where the name looks familiar. Change any of them, or choose Don't import.
        </p>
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
                  .map((r) => cellText(r.cells[i]))
                  .filter(Boolean)
                  .slice(0, 3)
                const label = CONTACT_FIELDS.find((f) => f.key === mapping[i])?.label
                const clash = Boolean(label && dupFields.has(label))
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
                        aria-invalid={clash || undefined}
                        value={mapping[i] ?? ''}
                        onChange={(e) => setMapping((m) => headers.map((_, j) => (j === i ? e.target.value || null : (m[j] ?? null))))}
                        className={cn('h-9 min-w-44', !mapping[i] && 'text-muted')}
                      >
                        <option value="">Don't import</option>
                        {CONTACT_FIELDS.map((f) => (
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
        {blocked ? (
          <Alert tone="error">
            <ul className="flex flex-col gap-0.5">
              {check.duplicates.map((d) => (
                <li key={d.field}>
                  {d.field} is chosen for more than one column ({d.columns.map((c) => `“${c}”`).join(', ')}). Pick one, and set the others to Don't
                  import or another field.
                </li>
              ))}
              {check.missing.map((f) => (
                <li key={f}>{f} is required, but no column is set to it. Choose the column that holds the {f.toLowerCase()}.</li>
              ))}
            </ul>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button variant="secondary" onClick={() => setStep('file')}>
            <ArrowLeft aria-hidden="true" strokeWidth={1.5} /> Back
          </Button>
          <Button disabled={blocked} onClick={() => setStep('preview')}>
            Next: preview
          </Button>
        </DialogFooter>
      </div>
    )
  }

  if (step === 'preview') {
    const cols = CONTACT_FIELDS.filter((f) => mapping.includes(f.key))
    const shown = prepared.slice(0, PREVIEW_LIMIT)
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm" role="status">
          <span className="inline-flex items-center gap-1.5 font-semibold text-on-track">
            <Check aria-hidden="true" className="size-4" /> {plural(ready.length, 'contact')} to import
          </span>
          {duplicates.length ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-at-risk">
              <XCircle aria-hidden="true" strokeWidth={1.75} className="size-4" /> {duplicates.length} {duplicates.length === 1 ? 'duplicate' : 'duplicates'} to skip
            </span>
          ) : null}
          {errors.length ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-off-track">
              <XCircle aria-hidden="true" strokeWidth={1.75} className="size-4" /> {plural(errors.length, 'row')} with errors to skip
            </span>
          ) : null}
        </div>
        <div className="max-h-[50vh] overflow-auto rounded border border-border bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Contacts to import, with any rows that will be skipped</caption>
            <thead className="sticky top-0 bg-surface">
              <tr className="border-b border-border text-left">
                <th scope="col" className="label-caps px-3 py-2">
                  Row
                </th>
                <th scope="col" className="label-caps px-3 py-2">
                  Status
                </th>
                {cols.map((f) => (
                  <th key={f.key} scope="col" className="label-caps px-3 py-2">
                    {f.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr
                  key={r.line}
                  className={cn(
                    'border-b border-border align-top last:border-0',
                    r.status === 'error' && 'bg-off-track-tint/60',
                    r.status === 'duplicate' && 'bg-at-risk-tint',
                  )}
                >
                  <td className="px-3 py-2 text-muted tabular-nums">{r.line}</td>
                  <td className="min-w-48 max-w-72 px-3 py-2 text-[13px]">
                    {r.status === 'ready' ? (
                      <span className="text-on-track">Ready</span>
                    ) : (
                      <span className={r.status === 'error' ? 'text-off-track' : 'text-at-risk'}>
                        {r.status === 'error' ? 'Error: ' : 'Duplicate: '}
                        {r.reasons.join(' ')}
                      </span>
                    )}
                  </td>
                  {cols.map((f) => (
                    <td key={f.key} className="max-w-56 truncate px-3 py-2 text-ink" title={r.values[f.key]}>
                      {r.values[f.key] || <span className="text-muted">·</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {prepared.length > shown.length ? (
          <p className="text-[13px] text-muted">
            Showing the first {PREVIEW_LIMIT} of {prepared.length} rows. The rest are checked the same way.
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="secondary" onClick={() => setStep('map')} disabled={Boolean(importing)}>
            <ArrowLeft aria-hidden="true" strokeWidth={1.5} /> Back
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={Boolean(importing)}>
            Cancel
          </Button>
          <Button disabled={!ready.length || Boolean(importing)} onClick={() => void runImport()}>
            {importing ? `Importing ${importing.done} of ${importing.total}…` : `Confirm: import ${plural(ready.length, 'contact')}`}
          </Button>
        </DialogFooter>
      </div>
    )
  }

  if (!result) return null
  const skipped = [...result.duplicates, ...result.errors].sort((a, b) => a.line - b.line)
  return (
    <div className="flex flex-col gap-4">
      <Alert tone={result.imported ? 'success' : 'error'}>{importSummary(result.imported, result.duplicates.length, result.errors.length)}.</Alert>
      {skipped.length ? (
        <div className="flex flex-col gap-2">
          <p className="label-caps">Skipped rows</p>
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto text-sm text-ink">
            {skipped.map((r) => (
              <li key={r.line}>
                Row {r.line}
                {r.values.name ? ` (${r.values.name})` : ''}: {r.status === 'duplicate' ? 'Duplicate. ' : 'Error. '}
                {r.reasons.join(' ')}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <DialogFooter>
        <Button onClick={onClose}>Done</Button>
      </DialogFooter>
    </div>
  )
}
