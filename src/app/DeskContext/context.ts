import { createContext } from 'react'
import type { Desk } from '../../useDesk'

export const DeskContext = createContext<Desk | null>(null)
