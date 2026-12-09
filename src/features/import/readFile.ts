import type { Grid } from './logic'

export interface Sheet {
  name: string
  grid: Grid
}

export const MAX_IMPORT_FILE_MB = 10
export const ACCEPT = '.xlsx,.csv,.xls,.tsv,.txt'

/**
 * Read a spreadsheet in the browser. Nothing is uploaded: the file is parsed here and only the
 * rows you import are saved. The parsers load on demand to keep them out of the main bundle.
 */
export async function readSpreadsheet(file: File): Promise<Sheet[]> {
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  if (file.size > MAX_IMPORT_FILE_MB * 1024 * 1024) {
    throw new Error(`That file is larger than ${MAX_IMPORT_FILE_MB} MB. Split it into smaller files and import each one.`)
  }
  if (ext === 'xls') {
    throw new Error('Older .xls files can’t be read here. Open the file in Excel, choose File › Save As, pick Excel Workbook (.xlsx) or CSV, and import that file.')
  }
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const { default: Papa } = await import('papaparse')
    const text = await file.text()
    const res = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy', delimiter: ext === 'tsv' ? '\t' : '' })
    if (!res.data.length) throw new Error('The file is empty.')
    return [{ name: file.name, grid: res.data }]
  }
  if (ext === 'xlsx') {
    const { default: readXlsxFile } = await import('read-excel-file/browser')
    try {
      const sheets = await readXlsxFile(file)
      return sheets.map((s) => ({ name: s.sheet, grid: s.data as Grid }))
    } catch {
      throw new Error('This file couldn’t be read as an Excel workbook. Check that it opens in Excel, or save it as .csv and try again.')
    }
  }
  throw new Error('Choose an Excel (.xlsx) or CSV (.csv) file.')
}
