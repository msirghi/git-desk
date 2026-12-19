// The one way to keep something in the browser: localStorage (kept) or sessionStorage (this tab).
//
// Values are written as JSON and read back through a parser that checks them, so a value from an
// older version, another shape, or a hand edit gives the fallback instead of breaking the page.
// Values written before this module (plain strings such as `squash` or `1`) still read: what is
// not JSON is handed to the parser as the string it is.
//
// Reads are cached per key, so hooks get the same object until the value changes; a write, here or
// in another tab, tells everyone who reads that key. Readers of one key share one parser: the
// first read parses it.
import { useCallback, useSyncExternalStore } from 'react'

export type Area = 'local' | 'session'

/** Turns what was stored into a value, or undefined when it isn't one. */
export type Parse<T> = (raw: unknown) => T | undefined

export interface StoreOptions<T> {
  area?: Area
  parse?: Parse<T>
}

const areaOf = (area: Area = 'local'): Storage => (area === 'session' ? sessionStorage : localStorage)
const id = (key: string, area: Area = 'local') => `${area}:${key}`

/**
 * Before 1.2 every key began with `git-desk:` (Reef's old name). The first page of 1.2 renames
 * them to `reef:`, so tabs, layout and settings stay. Once nobody runs a version from before
 * 1.2, this goes.
 */
export function moveLegacyKeys(store: Storage) {
  const old = 'git-desk:'
  const keys: string[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (key?.startsWith(old)) keys.push(key)
  }
  for (const key of keys) {
    const next = `reef:${key.slice(old.length)}`
    const value = store.getItem(key)
    if (store.getItem(next) === null && value !== null) store.setItem(next, value)
    store.removeItem(key)
  }
}

for (const area of ['local', 'session'] as const) {
  try {
    moveLegacyKeys(areaOf(area))
  } catch {
    // storage blocked or full: the old keys stay, the page starts fresh
  }
}

const cache = new Map<string, unknown>()
const listeners = new Map<string, Set<() => void>>()

function tell(cacheId: string) {
  for (const l of listeners.get(cacheId) ?? []) l()
}

/** What is stored under the key: JSON when it is JSON, else the string itself; null when nothing. */
function raw(key: string, area?: Area): unknown {
  const text = areaOf(area).getItem(key)
  if (text === null) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    // written before values were JSON: a plain string
    return text
  }
}

/** Reads a value: the fallback when nothing is stored or the parser turns it down. */
export function readStored<T>(key: string, fallback: T, { area, parse }: StoreOptions<T> = {}): T {
  const k = id(key, area)
  // the cache holds what is stored (undefined: nothing usable), never a reader's fallback
  if (!cache.has(k)) {
    const stored = raw(key, area)
    cache.set(k, stored === null ? undefined : parse ? parse(stored) : stored)
  }
  return (cache.get(k) as T | undefined) ?? fallback
}

/** Writes a value (null or undefined removes it) and tells everyone who reads the key. */
export function writeStored(key: string, value: unknown, area?: Area) {
  const k = id(key, area)
  try {
    if (value === null || value === undefined) areaOf(area).removeItem(key)
    else areaOf(area).setItem(key, JSON.stringify(value))
  } catch (e) {
    // full, or switched off (private windows): the value still holds until the page reloads
    console.warn(`Could not keep ${key} in the browser`, e)
  }
  if (value === null || value === undefined) cache.delete(k)
  else cache.set(k, value)
  tell(k)
}

export const removeStored = (key: string, area?: Area) => writeStored(key, null, area)

/** Calls back when the key changes, in this tab or another. */
export function subscribeStored(key: string, cb: () => void, area?: Area): () => void {
  const k = id(key, area)
  let set = listeners.get(k)
  if (!set) listeners.set(k, (set = new Set()))
  set.add(cb)
  return () => {
    set.delete(cb)
  }
}

// another tab wrote: read it again
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    const area: Area = e.storageArea === sessionStorage ? 'session' : 'local'
    if (e.key === null) {
      // cleared
      const keys = [...cache.keys()].filter((k) => k.startsWith(`${area}:`))
      for (const k of keys) cache.delete(k)
      for (const k of keys) tell(k)
      return
    }
    cache.delete(id(e.key, area))
    tell(id(e.key, area))
  })

/** A stored value as React state: re-renders when it changes, here or in another tab. */
export function useStored<T>(key: string, fallback: T, options: StoreOptions<T> = {}): [T, (value: T) => void] {
  const { area } = options
  const value = useSyncExternalStore(
    (cb) => subscribeStored(key, cb, area),
    () => readStored(key, fallback, options),
  )
  const set = useCallback((next: T) => writeStored(key, next, area), [key, area])
  return [value, set]
}

/** One fixed key: read, write, watch and use it without repeating the key and its parser. */
export function storedValue<T>(key: string, fallback: T, options: StoreOptions<T> = {}) {
  const { area } = options
  return {
    get: () => readStored(key, fallback, options),
    set: (value: T) => writeStored(key, value, area),
    remove: () => removeStored(key, area),
    subscribe: (cb: () => void) => subscribeStored(key, cb, area),
    use: () => useStored(key, fallback, options)[0],
  }
}

/** Forgets what was read, so the next read goes to the browser again. For tests. */
export const clearStoredCache = () => cache.clear()
