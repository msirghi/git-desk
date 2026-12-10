// Favorite repositories: starred ones stay at the top of the start page and come first in
// the search. Kept in this browser.
import { useSyncExternalStore } from 'react'

const STORE = 'git-desk:favorites'
const listeners = new Set<() => void>()

let favs: string[] = (() => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
})()

export function toggleFavorite(id: string) {
  favs = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id]
  localStorage.setItem(STORE, JSON.stringify(favs))
  for (const l of listeners) l()
}

/** Puts a favorite before another one (null: last). */
export function moveFavorite(id: string, before: string | null) {
  const rest = favs.filter((x) => x !== id)
  const at = before ? rest.indexOf(before) : -1
  rest.splice(at < 0 ? rest.length : at, 0, id)
  favs = rest
  localStorage.setItem(STORE, JSON.stringify(favs))
  for (const l of listeners) l()
}

export const isFavorite = (id: string) => favs.includes(id)

export function useFavorites(): string[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => favs,
  )
}

/** Favorites first, in the order you put them; the rest keep theirs. */
export function favoritesFirst<T extends { id: string }>(list: T[], fav: string[]): T[] {
  const rank = (x: T) => {
    const i = fav.indexOf(x.id)
    return i < 0 ? fav.length : i
  }
  return list.toSorted((a, b) => rank(a) - rank(b))
}
