export type CsvValue = string | number | boolean | null | undefined

/**
 * One CSV field. Values that a spreadsheet would run as a formula (starting with =, +, - or @)
 * get a leading apostrophe so opening the export can't run anything.
 */
export function csvField(v: CsvValue): string {
  if (v === null || v === undefined) return ''
  let s = String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(headers: string[], rows: CsvValue[][]): string {
  return [headers, ...rows].map((r) => r.map(csvField).join(',')).join('\r\n')
}

/** Save as a .csv file. The byte-order mark makes Excel read the text as UTF-8. */
export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
