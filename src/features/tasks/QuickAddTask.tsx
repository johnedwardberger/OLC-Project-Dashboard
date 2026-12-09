import { useEffect, useState } from 'react'
import { useMatch } from 'react-router-dom'
import { TaskDialog } from './TaskDialog'

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/** Press N anywhere (outside a text field) to add a task. Defaults to the project you're looking at. */
export function QuickAddTask() {
  const [open, setOpen] = useState(false)
  const match = useMatch('/projects/:projectId/*')
  const projectId = match?.params.projectId

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'n' && e.key !== 'N') return
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(e.target)) return
      if (document.querySelector('[role="dialog"], [role="menu"]')) return
      e.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return <TaskDialog open={open} onOpenChange={setOpen} defaults={{ project_id: projectId }} />
}
