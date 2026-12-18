import type { ReactNode } from 'react'
import { useDesk } from '../../useDesk'
import { DeskContext } from './context'

interface DeskProviderProps {
  children: ReactNode
}

/** Holds the app state (repositories, toasts, pull requests) once, for every page below it. */
export function DeskProvider({ children }: DeskProviderProps) {
  const desk = useDesk()
  return <DeskContext value={desk}>{children}</DeskContext>
}
