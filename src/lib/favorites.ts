// Favorite repositories: starred ones stay at the top of the start page and come first in
// the search. Kept in this browser.
import { asStrings, storedValue } from './storage'

const favorites = storedValue<string[]>('git-desk:favorites', [], { parse: asStrings })

export function toggleFavorite(id: string) {
  const favs = favorites.get()
  favorites.set(favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id])
}

/** Puts a favorite before another one (null: last). */
export function moveFavorite(id: string, before: string | null) {
  const rest = favorites.get().filter((x) => x !== id)
  const at = before ? rest.indexOf(before) : -1
  rest.splice(at < 0 ? rest.length : at, 0, id)
  favorites.set(rest)
}

export const isFavorite = (id: string) => favorites.get().includes(id)

export const useFavorites = (): string[] => favorites.use()

/** Favorites first, in the order you put them; the rest keep theirs. */
export function favoritesFirst<T extends { id: string }>(list: T[], fav: string[]): T[] {
  const rank = (x: T) => {
    const i = fav.indexOf(x.id)
    return i < 0 ? fav.length : i
  }
  return list.toSorted((a, b) => rank(a) - rank(b))
}
