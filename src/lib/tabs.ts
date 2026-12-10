// Tabs: every repository and pull request you open stays in a bar at the top, so you can
// switch between projects. Each tab remembers where you were in it (Changes, Commits…).
// Kept in this browser.
import { useSyncExternalStore } from 'react'

export interface Tab {
  /** "repo:<id>" or "pull:<host>/<owner>/<name>/<number>" */
  key: string
  /** Where you were in it, as the address after "#". */
  hash: string
}

const STORE = 'git-desk:tabs'
const RECENT = 'git-desk:tabs-recent'
const MAX = 12
const listeners = new Set<() => void>()

let tabs: Tab[] = (() => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]')
    return Array.isArray(v) ? (v as Tab[]).filter((t) => typeof t?.key === 'string') : []
  } catch {
    return []
  }
})()

/** Tab keys, the one you were on last first: the order of the ⌃Tab switcher. */
let recent: string[] = (() => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]')
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : []
  } catch {
    return []
  }
})()

function visit(key: string) {
  if (recent[0] === key) return
  recent = [key, ...recent.filter((k) => k !== key)].slice(0, 50)
  localStorage.setItem(RECENT, JSON.stringify(recent))
}

/** The open tabs, the most recently used first. */
export function recentTabs(): Tab[] {
  const rank = (k: string) => {
    const i = recent.indexOf(k)
    return i < 0 ? recent.length : i
  }
  return tabs.toSorted((a, b) => rank(a.key) - rank(b.key))
}

/** A tab's name: the repository's, or "name #12" for a pull request. */
export function tabLabel(t: Tab, repos: { id: string; name: string }[] | null): string {
  if (t.key.startsWith('repo:')) return repos?.find((r) => r.id === t.key.slice(5))?.name ?? 'Repository'
  const [, , name, n] = t.key.slice(5).split('/')
  return `${name} #${n}`
}

function save(next: Tab[]) {
  tabs = next
  localStorage.setItem(STORE, JSON.stringify(tabs))
  for (const l of listeners) l()
}

/** The tab an address belongs to, or null for pages that are not tabs (start page, settings…). */
export function tabOf(hash: string): string | null {
  const repo = /^#\/repo\/(\w+)/.exec(hash)
  if (repo) return `repo:${repo[1]}`
  const pull = /^#\/pull\/([\w.-]+\/[\w.-]+\/[\w.-]+\/\d+)$/.exec(hash)
  return pull ? `pull:${pull[1]}` : null
}

/** Called on every address change: opens the tab, or remembers where you are in it. */
function track() {
  const key = tabOf(location.hash)
  if (!key) return
  visit(key)
  const at = tabs.findIndex((t) => t.key === key)
  if (at >= 0) {
    if (tabs[at].hash !== location.hash) save(tabs.map((t, i) => (i === at ? { ...t, hash: location.hash } : t)))
  } else save([...tabs, { key, hash: location.hash }].slice(-MAX))
}
window.addEventListener('hashchange', track)
track()

export function useTabs(): Tab[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => tabs,
  )
}

export const currentTab = () => tabOf(location.hash)

export function goTab(i: number) {
  const t = tabs[i]
  if (t) location.hash = t.hash.slice(1)
}

/** The next (+1) or previous (-1) tab, around the ends; from the start page, the first or last. */
export function stepTab(by: 1 | -1) {
  if (!tabs.length) return
  const at = tabs.findIndex((t) => t.key === currentTab())
  const next = at < 0 ? (by > 0 ? 0 : tabs.length - 1) : (at + by + tabs.length) % tabs.length
  goTab(next)
}

/** Closes a tab; closing the one you are on goes to its neighbour, or the start page. */
export function closeTab(key: string) {
  const at = tabs.findIndex((t) => t.key === key)
  if (at < 0) return
  const rest = tabs.filter((t) => t.key !== key)
  const wasOpen = currentTab() === key
  save(rest)
  if (wasOpen) location.hash = rest.length ? rest[Math.min(at, rest.length - 1)].hash.slice(1) : ''
}

/** Drops tabs of repositories that are gone. */
export function pruneTabs(repoIds: string[]) {
  const known = new Set(repoIds)
  const next = tabs.filter((t) => !t.key.startsWith('repo:') || known.has(t.key.slice(5)))
  if (next.length !== tabs.length) save(next)
}
