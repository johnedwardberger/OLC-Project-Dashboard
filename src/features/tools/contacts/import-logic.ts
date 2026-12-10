import { cellText, type Cell, type FieldDef, type Grid, type Mapping } from '@/features/import/logic'
import type { ContactInput } from '../types'

/** The directory fields a spreadsheet column can be imported as. Lengths match the database limits. */
export const CONTACT_FIELDS: (FieldDef & { key: ContactField; max: number })[] = [
  { key: 'name', label: 'Name', required: true, max: 200, aliases: ['name', 'full name', 'contact', 'contact name', 'person', 'display name'] },
  {
    key: 'email',
    label: 'Email',
    required: true,
    max: 320,
    aliases: ['email', 'e mail', 'email address', 'e mail address', 'mail', 'work email', 'email id'],
  },
  { key: 'role', label: 'Role', max: 200, aliases: ['role', 'title', 'job title', 'position', 'job', 'job role'] },
  {
    key: 'organization',
    label: 'Organization',
    max: 200,
    aliases: ['organization', 'organisation', 'org', 'company', 'company name', 'employer', 'firm', 'agency', 'business'],
  },
  { key: 'phone', label: 'Phone', max: 50, aliases: ['phone', 'phone number', 'telephone', 'tel', 'mobile', 'cell', 'work phone', 'phone no'] },
  { key: 'notes', label: 'Notes', max: 5000, aliases: ['notes', 'note', 'comments', 'comment', 'remarks', 'description'] },
]

export type ContactField = 'name' | 'email' | 'role' | 'organization' | 'phone' | 'notes'

/** Same check as the Add contact form. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[_\-.:#/()*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Words that point to a field when a header isn't an exact match, e.g. "Contact E-mail Addr" or "Company / Org". */
const KEYWORDS: [ContactField, RegExp][] = [
  ['email', /\be ?mail\b/],
  ['phone', /\b(phone|tel|telephone|mobile|cell)\b/],
  ['organization', /\b(organi[sz]ation|org|company|employer|firm|agency)\b/],
  ['role', /\b(role|title|position)\b/],
  ['notes', /\b(notes?|comments?|remarks)\b/],
  ['name', /\bname\b/],
]

/**
 * A best guess at the field for each header. Exact names and aliases win first, then headers that
 * contain a telling word. Each field is used once at most, so later look-alike columns are left unmapped.
 */
export function guessContactMapping(headers: string[]): Mapping {
  const out: Mapping = headers.map(() => null)
  const used = new Set<string>()
  const ns = headers.map(norm)
  ns.forEach((n, i) => {
    const f = CONTACT_FIELDS.find((f) => !used.has(f.key) && (norm(f.label) === n || f.aliases.includes(n)))
    if (f) {
      out[i] = f.key
      used.add(f.key)
    }
  })
  ns.forEach((n, i) => {
    if (out[i]) return
    const hit = KEYWORDS.find(([key, re]) => !used.has(key) && re.test(n))
    if (hit) {
      out[i] = hit[0]
      used.add(hit[0])
    }
  })
  return out
}

export interface MappingCheck {
  /** Fields chosen for more than one column. These block the import. */
  duplicates: { field: string; columns: string[] }[]
  /** Required fields that no column is mapped to. */
  missing: string[]
}

export function checkContactMapping(mapping: Mapping, headers: string[]): MappingCheck {
  const duplicates: MappingCheck['duplicates'] = []
  for (const f of CONTACT_FIELDS) {
    const cols = mapping.flatMap((k, i) => (k === f.key ? [headers[i] ?? `Column ${i + 1}`] : []))
    if (cols.length > 1) duplicates.push({ field: f.label, columns: cols })
  }
  const missing = CONTACT_FIELDS.filter((f) => f.required && !mapping.includes(f.key)).map((f) => f.label)
  return { duplicates, missing }
}

export interface SheetRow {
  /** 1-based row number in the sheet, counting the header as row 1. */
  line: number
  cells: Cell[]
}

/** Rows after the header, keeping their sheet row numbers and leaving out rows with nothing in them. */
export function contactSheetRows(grid: Grid): SheetRow[] {
  const out: SheetRow[] = []
  grid.slice(1).forEach((cells, i) => {
    if (cells.some((c) => cellText(c) !== '')) out.push({ line: i + 2, cells })
  })
  return out
}

export type RowStatus = 'ready' | 'duplicate' | 'error'

export interface PreparedContact {
  line: number
  values: Partial<Record<ContactField, string>>
  status: RowStatus
  /** Why the row is skipped; empty when it's ready. */
  reasons: string[]
  /** Set when the row is ready to insert. */
  record: ContactInput | null
}

export const normEmail = (s: string) => s.trim().toLowerCase()

/**
 * Turn sheet rows into directory contacts using the chosen mapping. Rows with a missing name or email,
 * an invalid email or a value that's too long are errors. A row whose email is already in the directory,
 * or on an earlier row that will be imported, is a duplicate. Nothing is ever merged or updated.
 */
export function prepareContacts(rows: SheetRow[], mapping: Mapping, existingEmails: Iterable<string>): PreparedContact[] {
  const known = new Map<string, string>()
  for (const e of existingEmails) {
    const n = normEmail(e)
    if (n) known.set(n, 'the directory')
  }
  return rows.map(({ line, cells }) => {
    const values: PreparedContact['values'] = {}
    mapping.forEach((key, i) => {
      if (key) values[key as ContactField] = cellText(cells[i])
    })
    const reasons: string[] = []
    if (!values.name) reasons.push('Name is missing.')
    if (!values.email) reasons.push('Email is missing.')
    else if (!EMAIL_RE.test(values.email)) reasons.push(`“${values.email}” isn't a valid email address.`)
    for (const f of CONTACT_FIELDS) {
      const v = values[f.key]
      if (v && v.length > f.max) reasons.push(`${f.label} is longer than ${f.max.toLocaleString()} characters.`)
    }
    if (reasons.length) return { line, values, status: 'error', reasons, record: null }

    const email = normEmail(values.email!)
    const seen = known.get(email)
    if (seen) {
      return { line, values, status: 'duplicate', reasons: [`${values.email} is already in ${seen}.`], record: null }
    }
    known.set(email, `row ${line}`)
    const record: ContactInput = {
      project_id: null,
      name: values.name!,
      email: values.email!,
      role: values.role ?? '',
      organization: values.organization ?? '',
      phone: values.phone ?? '',
      notes: values.notes ?? '',
    }
    return { line, values, status: 'ready', reasons: [], record }
  })
}

export function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** "12 contacts imported, 3 skipped as duplicates, 1 skipped due to errors" */
export function importSummary(imported: number, duplicates: number, errors: number): string {
  return `${plural(imported, 'contact')} imported, ${duplicates} skipped as ${duplicates === 1 ? 'a duplicate' : 'duplicates'}, ${errors} skipped due to ${errors === 1 ? 'an error' : 'errors'}`
}
