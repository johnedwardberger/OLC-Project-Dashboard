import { useCallback, useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Placeholder } from '@tiptap/extension-placeholder'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import {
  AlertCircle,
  Bold,
  Check,
  Loader2,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { cn } from '@/lib/utils'

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'error'

const SAVE_DELAY_MS = 800

export interface DocPatch {
  title?: string
  content?: JSONContent
  text?: string
}

/** Checklist lines remember the task made from them, so the button isn't offered twice. */
const ActionTaskItem = TaskItem.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      taskId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-task-id'),
        renderHTML: (attrs: { taskId?: string | null }) => (attrs.taskId ? { 'data-task-id': attrs.taskId } : {}),
      },
    }
  },
})

interface Props {
  /** Stable id of the document being edited, used for element ids. */
  docId: string
  title: string
  content: JSONContent
  titlePlaceholder?: string
  titleLabel?: string
  onSave: (patch: DocPatch) => Promise<unknown>
  /** Shown beside the save status, between the title and the toolbar. */
  meta: React.ReactNode
  /** Shown between the status line and the toolbar. */
  below?: React.ReactNode
  /** Rendered under the text, with access to the editor. */
  footer?: (editor: Editor) => React.ReactNode
}

/**
 * Title plus rich-text body. Changes save on their own shortly after typing
 * stops, when you switch notes, and when you leave the page. Mount it with
 * key={note.id} so each note gets a fresh editor.
 */
export function NoteEditor({ docId, title: initialTitle, content, titlePlaceholder = 'Untitled note', titleLabel = 'Note title', onSave, meta, below, footer }: Props) {
  const [title, setTitle] = useState(initialTitle)
  const [state, setState] = useState<SaveState>('saved')
  const pending = useRef<DocPatch>({})
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const chain = useRef<Promise<void>>(Promise.resolve())
  const saveRef = useRef(onSave)
  useEffect(() => {
    saveRef.current = onSave
  }, [onSave])

  // Saves run one after another, so an older save can never land after a newer one.
  const flush = useCallback(() => {
    clearTimeout(timer.current)
    const patch = pending.current
    if (Object.keys(patch).length === 0) return
    pending.current = {}
    setState('saving')
    chain.current = chain.current.then(async () => {
      try {
        await saveRef.current(patch)
        setState(Object.keys(pending.current).length ? 'unsaved' : 'saved')
      } catch {
        pending.current = { ...patch, ...pending.current }
        setState('error')
      }
    })
  }, [])

  const queue = useCallback(
    (patch: DocPatch) => {
      pending.current = { ...pending.current, ...patch }
      setState('unsaved')
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, SAVE_DELAY_MS)
    },
    [flush],
  )

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      flush()
    }
  }, [flush])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } },
      }),
      TaskList,
      ActionTaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: 'Start writing…' }),
    ],
    content,
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: { attributes: { class: 'note-content', 'aria-label': 'Note text', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor: e }) => queue({ content: e.getJSON(), text: e.getText({ blockSeparator: '\n' }) }),
  })

  return (
    <div className="flex min-w-0 flex-col">
      <label htmlFor={`note-title-${docId}`} className="sr-only">
        {titleLabel}
      </label>
      <input
        id={`note-title-${docId}`}
        value={title}
        maxLength={300}
        placeholder={titlePlaceholder}
        onChange={(e) => {
          setTitle(e.target.value)
          queue({ title: e.target.value })
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            editor.commands.focus('start')
          }
        }}
        className="w-full border-0 bg-transparent px-0 font-serif text-2xl text-ink outline-none placeholder:text-muted/70 focus-visible:outline-none"
      />
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted">
        <SaveStatus state={state} onRetry={flush} />
        {meta}
      </div>
      {below}
      <Toolbar editor={editor} />
      <EditorContent editor={editor} className="mt-3" />
      {footer?.(editor)}
    </div>
  )
}

interface ToolDef {
  label: string
  icon: LucideIcon
  shortcut?: string
  isActive: (e: Editor) => boolean
  run: (e: Editor) => void
}

const TOOLS: (ToolDef | 'sep')[] = [
  { label: 'Bold', icon: Bold, shortcut: 'Ctrl+B', isActive: (e) => e.isActive('bold'), run: (e) => e.chain().focus().toggleBold().run() },
  { label: 'Italic', icon: Italic, shortcut: 'Ctrl+I', isActive: (e) => e.isActive('italic'), run: (e) => e.chain().focus().toggleItalic().run() },
  { label: 'Underline', icon: Underline, shortcut: 'Ctrl+U', isActive: (e) => e.isActive('underline'), run: (e) => e.chain().focus().toggleUnderline().run() },
  { label: 'Strikethrough', icon: Strikethrough, isActive: (e) => e.isActive('strike'), run: (e) => e.chain().focus().toggleStrike().run() },
  'sep',
  { label: 'Heading', icon: Heading2, isActive: (e) => e.isActive('heading', { level: 2 }), run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { label: 'Subheading', icon: Heading3, isActive: (e) => e.isActive('heading', { level: 3 }), run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  'sep',
  { label: 'Bulleted list', icon: List, isActive: (e) => e.isActive('bulletList'), run: (e) => e.chain().focus().toggleBulletList().run() },
  { label: 'Numbered list', icon: ListOrdered, isActive: (e) => e.isActive('orderedList'), run: (e) => e.chain().focus().toggleOrderedList().run() },
  { label: 'Checklist', icon: ListChecks, isActive: (e) => e.isActive('taskList'), run: (e) => e.chain().focus().toggleTaskList().run() },
  { label: 'Quote', icon: Quote, isActive: (e) => e.isActive('blockquote'), run: (e) => e.chain().focus().toggleBlockquote().run() },
]

function Toolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      on: TOOLS.map((t) => (t === 'sep' ? false : t.isActive(e))),
      link: e.isActive('link'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  })
  const [linkOpen, setLinkOpen] = useState(false)

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="sticky top-0 z-10 -mx-1 mt-3 flex flex-wrap items-center gap-0.5 border-y border-border bg-surface px-1 py-1"
    >
      {TOOLS.map((t, i) =>
        t === 'sep' ? (
          <span key={`sep-${i}`} aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
        ) : (
          <ToolButton
            key={t.label}
            label={t.shortcut ? `${t.label} (${t.shortcut})` : t.label}
            icon={t.icon}
            pressed={active.on[i] ?? false}
            onClick={() => t.run(editor)}
          />
        ),
      )}
      <ToolButton label="Link" icon={Link2} pressed={active.link} onClick={() => setLinkOpen(true)} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolButton label="Undo (Ctrl+Z)" icon={Undo2} disabled={!active.canUndo} onClick={() => editor.chain().focus().undo().run()} />
      <ToolButton label="Redo (Ctrl+Shift+Z)" icon={Redo2} disabled={!active.canRedo} onClick={() => editor.chain().focus().redo().run()} />
      <LinkDialog editor={editor} open={linkOpen} onOpenChange={setLinkOpen} />
    </div>
  )
}

function ToolButton({
  label,
  icon: Icon,
  pressed,
  disabled,
  onClick,
}: {
  label: string
  icon: LucideIcon
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed === undefined ? undefined : pressed}
      disabled={disabled}
      // Keep the text selection while clicking a toolbar button.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'inline-flex size-8 items-center justify-center rounded text-muted transition-colors hover:bg-page hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent',
        pressed && 'bg-navy/10 text-navy hover:bg-navy/15 hover:text-navy',
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.75} className="size-4" />
    </button>
  )
}

function normalizeUrl(raw: string): string | null {
  const v = raw.trim()
  if (!v) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`
  try {
    const u = new URL(withScheme)
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(u.protocol) ? u.toString() : null
  } catch {
    return null
  }
}

function LinkDialog({ editor, open, onOpenChange }: { editor: Editor; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Link"
        description="Select some text first, or the address itself becomes the link text."
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          document.getElementById('note-link')?.focus()
        }}
      >
        {open ? <LinkForm editor={editor} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function LinkForm({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const current = (editor.getAttributes('link') as { href?: string }).href ?? ''
  const [value, setValue] = useState(current)
  const [error, setError] = useState<string | undefined>()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const href = normalizeUrl(value)
    if (!href) {
      setError('Enter a web address, such as example.com.')
      return
    }
    const chain = editor.chain().focus().extendMarkRange('link')
    if (editor.state.selection.empty && !current) {
      chain.insertContent({ type: 'text', text: value.trim(), marks: [{ type: 'link', attrs: { href } }] }).run()
    } else {
      chain.setLink({ href }).run()
    }
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FormField id="note-link" label="Address" error={error}>
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://" />
      </FormField>
      <DialogFooter>
        {current ? (
          <Button
            type="button"
            variant="secondary"
            className="mr-auto"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run()
              onDone()
            }}
          >
            Remove link
          </Button>
        ) : null}
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit">Save link</Button>
      </DialogFooter>
    </form>
  )
}

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === 'error') {
    return (
      <span role="alert" className="inline-flex items-center gap-1.5 font-medium text-off-track">
        <AlertCircle aria-hidden="true" strokeWidth={1.75} className="size-3.5" />
        Not saved.
        <button type="button" onClick={onRetry} className="underline underline-offset-2">
          Try again
        </button>
      </span>
    )
  }
  return (
    <span aria-live="polite" className="inline-flex items-center gap-1.5">
      {state === 'saved' ? (
        <>
          <Check aria-hidden="true" strokeWidth={1.75} className="size-3.5 text-on-track" /> Saved
        </>
      ) : state === 'saving' ? (
        <>
          <Loader2 aria-hidden="true" strokeWidth={1.75} className="size-3.5 animate-spin" /> Saving…
        </>
      ) : (
        'Unsaved changes'
      )}
    </span>
  )
}
