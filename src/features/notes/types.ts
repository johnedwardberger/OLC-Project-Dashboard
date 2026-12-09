import type { JSONContent } from '@tiptap/react'

export interface Note {
  id: string
  project_id: string
  title: string
  content: JSONContent
  content_text: string
  pinned: boolean
  created_at: string
  updated_at: string
  created_by: string | null
  updated_by: string | null
}

export type NotePatch = Partial<Pick<Note, 'title' | 'content' | 'content_text' | 'pinned'>>
