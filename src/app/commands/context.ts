import { createContext, useContext } from 'react'

export type PaletteMode = 'search' | 'update' | 'metric'

export interface GlobalActions {
  openPalette: (mode?: PaletteMode) => void
  newProject: () => void
  newTask: () => void
  /** Post an update: for the project on screen, otherwise pick a project first. */
  postUpdate: () => void
  logMetric: () => void
  showShortcuts: () => void
}

export const GlobalActionsContext = createContext<GlobalActions | null>(null)

export function useGlobalActions(): GlobalActions {
  const ctx = useContext(GlobalActionsContext)
  if (!ctx) throw new Error('useGlobalActions must be used inside <GlobalActionsProvider>')
  return ctx
}
