import { describe, expect, it } from 'vitest'
import { matchesNote, noteSnippet, noteTitle, sortNotes } from '@/features/notes/logic'
import type { Note } from '@/features/notes/types'
import { canPreview, fileKind, formatBytes, mimeFor, storagePathFor, uploadProblem, withExtension } from '@/features/files/logic'

const note = (over: Partial<Note>): Note => ({
  id: 'n',
  project_id: 'p',
  title: '',
  content: { type: 'doc', content: [] },
  content_text: '',
  pinned: false,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  created_by: null,
  updated_by: null,
  ...over,
})

describe('notes', () => {
  it('puts pinned notes first, then the most recently edited', () => {
    const list = sortNotes([
      note({ id: 'old', updated_at: '2026-12-01T00:00:00Z' }),
      note({ id: 'new', updated_at: '2026-12-08T00:00:00Z' }),
      note({ id: 'pin', pinned: true, updated_at: '2026-11-01T00:00:00Z' }),
    ])
    expect(list.map((n) => n.id)).toEqual(['pin', 'new', 'old'])
  })
  it('names untitled notes and trims previews', () => {
    expect(noteTitle({ title: '  ' })).toBe('Untitled note')
    expect(noteSnippet('a\n\n b', 10)).toBe('a b')
    expect(noteSnippet('x'.repeat(30), 10)).toHaveLength(10)
  })
  it('searches titles and text', () => {
    const n = note({ title: 'Kickoff', content_text: 'Budget is $40k' })
    expect(matchesNote(n, 'kick')).toBe(true)
    expect(matchesNote(n, 'BUDGET')).toBe(true)
    expect(matchesNote(n, 'lease')).toBe(false)
  })
})

describe('files', () => {
  it('accepts supported types by extension', () => {
    expect(mimeFor('Plan.PDF')).toBe('application/pdf')
    expect(mimeFor('budget.xlsx')).toContain('spreadsheetml')
    expect(mimeFor('setup.exe')).toBeNull()
    expect(mimeFor('README')).toBeNull()
  })
  it('explains why a file cannot be uploaded', () => {
    expect(uploadProblem({ name: 'a.pdf', size: 10 }, 50)).toBeNull()
    expect(uploadProblem({ name: 'a.exe', size: 10 }, 50)).toMatch(/not a supported/)
    expect(uploadProblem({ name: 'a.pdf', size: 11 * 1024 * 1024 }, 10)).toMatch(/10 MB/)
    expect(uploadProblem({ name: 'a.pdf', size: 60 * 1024 * 1024 }, 500)).toMatch(/50 MB/)
    expect(uploadProblem({ name: 'a.pdf', size: 0 }, 50)).toMatch(/empty/)
  })
  it('builds safe storage paths inside the project folder', () => {
    expect(storagePathFor('p1', 'Site plan (v2) é.pdf', 'u1')).toBe('p1/u1-Site-plan-v2-e.pdf')
    expect(storagePathFor('p1', '../../etc.pdf', 'u1')).toBe('p1/u1-etc.pdf')
    expect(storagePathFor('p1', '日本.png', 'u1')).toBe('p1/u1-file.png')
  })
  it('keeps the extension on rename', () => {
    expect(withExtension('Contract final', 'contract.docx')).toBe('Contract final.docx')
    expect(withExtension('Contract.docx', 'contract.docx')).toBe('Contract.docx')
  })
  it('knows what it can preview', () => {
    expect(fileKind('a.pptx')).toBe('slides')
    expect(canPreview('a.pdf')).toBe(true)
    expect(canPreview('a.jpg')).toBe(true)
    expect(canPreview('a.heic')).toBe(false)
    expect(canPreview('a.docx')).toBe(false)
  })
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(25 * 1024 * 1024)).toBe('25 MB')
  })
})
