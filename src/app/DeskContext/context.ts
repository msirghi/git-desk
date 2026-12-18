import { createContext } from 'react'
import type { Desk } from '../../lib/types'

export const DeskContext = createContext<Desk | null>(null)
