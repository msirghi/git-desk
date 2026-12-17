// The sidebar can be narrowed to a strip of icons, for more room to work. The choice is kept,
// and set on <html> before the first paint (imported from main.tsx) so nothing jumps.
import { useSyncExternalStore } from 'react'

const KEY = 'git-desk:sidebar-narrow'
const EVENT = 'git-desk:sidebar-narrow'

const apply = (narrow: boolean) => {
  if (narrow) document.documentElement.dataset.side = 'narrow'
  else delete document.documentElement.dataset.side
}
apply(localStorage.getItem(KEY) === 'true')

export const sidebarNarrow = () => localStorage.getItem(KEY) === 'true'

export function setSidebarNarrow(narrow: boolean) {
  localStorage.setItem(KEY, String(narrow))
  apply(narrow)
  window.dispatchEvent(new Event(EVENT))
}

export function useSidebarNarrow(): boolean {
  return useSyncExternalStore((cb) => {
    window.addEventListener(EVENT, cb)
    return () => window.removeEventListener(EVENT, cb)
  }, sidebarNarrow)
}
