import { use } from 'react'
import type { Desk } from '../../lib/types'
import { DeskContext } from './context'

/** The app state; any component under DeskProvider reads it here instead of taking it as a prop. */
export function useDeskContext(): Desk {
  const desk = use(DeskContext)
  if (!desk) throw new Error('useDeskContext must be used inside DeskProvider')
  return desk
}
