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

/** Favorites first, each group keeping its order. */
export function favoritesFirst<T extends { id: string }>(list: T[], fav: string[]): T[] {
  return list.toSorted((a, b) => Number(fav.includes(b.id)) - Number(fav.includes(a.id)))
}
