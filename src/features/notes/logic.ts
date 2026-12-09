import type { Note } from './types'

/** Pinned notes first, then the most recently edited. */
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updated_at.localeCompare(a.updated_at)
  })
}

export function noteTitle(note: Pick<Note, 'title'>): string {
  return note.title.trim() || 'Untitled note'
}

/** A one-line preview of the note's text. */
export function noteSnippet(text: string, max = 120): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

export function matchesNote(note: Note, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return note.title.toLowerCase().includes(q) || note.content_text.toLowerCase().includes(q)
}
