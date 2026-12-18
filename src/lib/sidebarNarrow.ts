// The sidebar can be narrowed to a strip of icons, for more room to work. The choice is kept,
// and set on <html> before the first paint (imported from main.tsx) so nothing jumps.
import { asBool, storedValue } from './storage'

const narrow = storedValue('git-desk:sidebar-narrow', false, { parse: asBool })

const apply = (narrow: boolean) => {
  if (narrow) document.documentElement.dataset.side = 'narrow'
  else delete document.documentElement.dataset.side
}
apply(narrow.get())
// another tab narrowed it
narrow.subscribe(() => apply(narrow.get()))

export const sidebarNarrow = narrow.get

export function setSidebarNarrow(on: boolean) {
  narrow.set(on)
  apply(on)
}

export const useSidebarNarrow = (): boolean => narrow.use()
