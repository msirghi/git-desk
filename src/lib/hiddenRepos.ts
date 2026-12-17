// Repositories you hid: they leave the start page and the sidebar until you show them
// again (Hidden on the start page). Kept in this browser.
import { useSyncExternalStore } from 'react'

const STORE = 'git-desk:hidden-repos'
const listeners = new Set<() => void>()

let hidden: string[] = (() => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
})()

export function setRepoHidden(id: string, hide: boolean) {
  if (hide === hidden.includes(id)) return
  hidden = hide ? [...hidden, id] : hidden.filter((x) => x !== id)
  localStorage.setItem(STORE, JSON.stringify(hidden))
  for (const l of listeners) l()
}

export function useHiddenRepos(): string[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => hidden,
  )
}
