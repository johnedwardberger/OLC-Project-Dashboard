import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useEditorState, type Editor } from '@tiptap/react'
import { Check, ListPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useCreateTask } from '@/features/tasks/hooks'

interface Item {
  pos: number
  text: string
  taskId: string | null
  checked: boolean
}

/** Every checklist line in the meeting notes; each can become a project task in one click. */
export function ActionItems({ editor, projectId }: { editor: Editor; projectId: string }) {
  const items = useEditorState({
    editor,
    selector: ({ editor: e }): Item[] => {
      const found: Item[] = []
      e.state.doc.descendants((node, pos) => {
        if (node.type.name === 'taskItem') {
          const attrs = node.attrs as { taskId?: string | null; checked?: boolean }
          found.push({ pos, text: node.textContent.trim(), taskId: attrs.taskId ?? null, checked: Boolean(attrs.checked) })
        }
        return true
      })
      return found
    },
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  })
  const create = useCreateTask()
  const [busy, setBusy] = useState<number | null>(null)

  const makeTask = async (item: Item) => {
    if (!item.text) return
    setBusy(item.pos)
    try {
      const task = await create.mutateAsync({ project_id: projectId, title: item.text.slice(0, 300) })
      // Remember the task on the line itself; this also saves the meeting.
      editor
        .chain()
        .command(({ tr }) => {
          const node = tr.doc.nodeAt(item.pos)
          if (!node || node.type.name !== 'taskItem') return false
          tr.setNodeMarkup(item.pos, undefined, { ...node.attrs, taskId: task.id })
          return true
        })
        .run()
      toast.success(`Task added: ${task.title}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not add the task.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="action-items-heading" className="mt-6 border-t border-border pt-4">
      <h3 id="action-items-heading" className="label-caps mb-2 font-sans">
        Action items
      </h3>
      {items.length ? (
        <ul className="flex flex-col gap-1.5">
          {items.map((item) => (
            <li key={item.pos} className="flex items-center gap-3 text-sm">
              <span className={item.text ? 'min-w-0 flex-1 truncate text-ink' : 'min-w-0 flex-1 text-muted italic'}>
                {item.text || 'Empty line'}
              </span>
              {item.taskId ? (
                <Link to="../tasks" className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-on-track hover:underline">
                  <Check aria-hidden="true" strokeWidth={1.75} className="size-3.5" /> Task added
                </Link>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  className="shrink-0"
                  disabled={!item.text || busy !== null}
                  onClick={() => void makeTask(item)}
                  aria-label={`Make a task: ${item.text}`}
                >
                  <ListPlus aria-hidden="true" strokeWidth={1.5} /> Make task
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">Add a checklist line (the checklist button in the toolbar, or type “[ ] ” at the start of a line) for each action item. Each one can then become a task.</p>
      )}
    </section>
  )
}
