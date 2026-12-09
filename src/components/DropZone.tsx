import { useRef, useState } from 'react'
import { CloudUpload } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  onFiles: (files: FileList) => void
  accept: string
  multiple?: boolean
  hint: string
  /** Button text on phones, where dragging isn't offered. */
  chooseLabel?: string
}

/** Drag-and-drop area with a keyboard-friendly browse button. */
export function DropZone({ onFiles, accept, multiple, hint, chooseLabel = multiple ? 'Choose files to upload' : 'Choose a file' }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const depth = useRef(0)

  return (
    <div
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        depth.current += 1
        setOver(true)
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        depth.current = 0
        setOver(false)
        if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files)
      }}
      className={cn(
        'flex flex-col items-center gap-2 rounded border-2 border-dashed px-6 py-8 text-center transition-colors',
        over ? 'border-navy bg-navy/5' : 'border-border bg-surface',
      )}
    >
      <CloudUpload aria-hidden="true" strokeWidth={1.5} className={cn('size-8', over ? 'text-navy' : 'text-muted')} />
      <p className="text-sm text-ink">
        <span className="hidden sm:inline">Drag {multiple ? 'files' : 'a file'} here, or </span>
        <button type="button" onClick={() => input.current?.click()} className="font-semibold text-navy underline underline-offset-4">
          <span className="sm:hidden">{chooseLabel}</span>
          <span className="hidden sm:inline">browse</span>
        </button>
      </p>
      <p className="text-[13px] text-muted">{hint}</p>
      <input
        ref={input}
        type="file"
        multiple={multiple}
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}
