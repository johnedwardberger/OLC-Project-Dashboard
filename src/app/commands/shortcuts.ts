/** Every keyboard shortcut, as shown in the ? overlay. */
export const SHORTCUTS: {
  keys: string[][]
  label: string
  group: 'General' | 'Go to'
}[] = [
  {
    keys: [
      ['Ctrl', 'K'],
      ['⌘', 'K'],
    ],
    label: 'Search and run commands',
    group: 'General',
  },
  { keys: [['/']], label: 'Search', group: 'General' },
  { keys: [['N']], label: 'New task', group: 'General' },
  { keys: [['?']], label: 'Show keyboard shortcuts', group: 'General' },
  { keys: [['Esc']], label: 'Close a dialog or menu', group: 'General' },
  { keys: [['G', 'D']], label: 'Dashboard', group: 'Go to' },
  { keys: [['G', 'P']], label: 'Projects', group: 'Go to' },
  { keys: [['G', 'K']], label: 'Kanban', group: 'Go to' },
  { keys: [['G', 'T']], label: 'Timeline', group: 'Go to' },
  { keys: [['G', 'C']], label: 'Calendar', group: 'Go to' },
  { keys: [['G', 'R']], label: 'Reports', group: 'Go to' },
  { keys: [['G', 'S']], label: 'Settings', group: 'Go to' },
]

/** Second key after G -> route. */
export const GO_KEYS: Record<string, string> = {
  d: '/',
  p: '/projects',
  k: '/kanban',
  t: '/timeline',
  c: '/calendar',
  r: '/reports',
  s: '/settings',
}

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/** A dialog or menu is already open, so single-key shortcuts stay out of the way. */
export function overlayOpen(): boolean {
  return Boolean(document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]'))
}
