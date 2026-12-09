import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { applyDrag, type DragMode } from './scale'

interface Props {
  /** yyyy-MM-dd, inclusive. For a single date pass the same value twice. */
  start: string
  end: string
  /** Left edge in px for `start`, and px per day. */
  left: number
  ppd: number
  label: string
  title?: string
  className?: string
  /** Allow dragging the edges to change one date. */
  resizable: boolean
  height?: number
  onCommit: (start: string, end: string) => void
  onOpen?: () => void
  children?: React.ReactNode
}

/**
 * A draggable bar. Drag the middle to move it, drag an edge to resize. With the keyboard,
 * the arrow keys move it a day (Shift: a week) and Enter opens it.
 */
export function TimelineBar({ start, end, left, ppd, label, title, className, resizable, height = 20, onCommit, onOpen, children }: Props) {
  const [drag, setDrag] = useState<{ mode: DragMode; delta: number } | null>(null)
  const origin = useRef<{ x: number; moved: boolean } | null>(null)

  const preview = drag ? applyDrag(drag.mode, start, end, drag.delta) : { start, end }
  const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
  const x = left + dayDiff(start, preview.start) * ppd
  const width = Math.max((dayDiff(preview.start, preview.end) + 1) * ppd, 8)

  const begin = (mode: DragMode) => (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    origin.current = { x: e.clientX, moved: false }
    setDrag({ mode, delta: 0 })
  }
  const move = (e: React.PointerEvent) => {
    if (!origin.current || !drag) return
    const delta = Math.round((e.clientX - origin.current.x) / ppd)
    if (Math.abs(e.clientX - origin.current.x) > 3) origin.current.moved = true
    if (delta !== drag.delta) setDrag({ ...drag, delta })
  }
  const end_ = () => {
    if (!drag) return
    const moved = origin.current?.moved
    const result = applyDrag(drag.mode, start, end, drag.delta)
    setDrag(null)
    origin.current = null
    if (drag.delta !== 0 && (result.start !== start || result.end !== end)) onCommit(result.start, result.end)
    else if (!moved) onOpen?.()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onOpen?.()
      return
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const step = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 7 : 1)
    const r = applyDrag('move', start, end, step)
    onCommit(r.start, r.end)
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-describedby="timeline-help"
      title={title}
      onKeyDown={onKeyDown}
      onPointerDown={begin('move')}
      onPointerMove={move}
      onPointerUp={end_}
      onPointerCancel={() => (setDrag(null), (origin.current = null))}
      className={cn(
        'absolute top-1/2 flex -translate-y-1/2 touch-none items-center overflow-hidden rounded-sm select-none',
        drag ? 'cursor-grabbing ring-2 ring-navy' : 'cursor-grab',
        className,
      )}
      style={{ left: x, width, height }}
    >
      {children}
      {resizable ? (
        <>
          <span aria-hidden="true" onPointerDown={begin('start')} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize" />
          <span aria-hidden="true" onPointerDown={begin('end')} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize" />
        </>
      ) : null}
      {drag && drag.delta !== 0 ? (
        <span className="pointer-events-none absolute -top-0 right-1 rounded-sm bg-ink px-1 text-[10px] text-white">
          {drag.delta > 0 ? '+' : ''}
          {drag.delta}d
        </span>
      ) : null}
    </div>
  )
}
