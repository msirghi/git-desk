// Find in a review: the query is shared with every diff through a context, and hits are
// marked inside the highlighted code like changed words are.
import { createContext } from 'react'
import type { Range } from './worddiff'

export const FindContext = createContext('')

export function findRanges(text: string, query: string): Range[] {
  if (!query) return []
  const out: Range[] = []
  const hay = text.toLowerCase()
  const q = query.toLowerCase()
  for (let i = hay.indexOf(q); i >= 0; i = hay.indexOf(q, i + q.length)) out.push([i, i + q.length])
  return out
}

/** Files with at least one hit, for opening them and counting. */
export function filesWithHits<T extends { hunks: { lines: { text: string }[] }[]; path: string }>(
  files: T[],
  query: string,
): Set<string> {
  const q = query.toLowerCase()
  const hit = new Set<string>()
  if (!q) return hit
  for (const f of files) if (f.hunks.some((h) => h.lines.some((l) => l.text.toLowerCase().includes(q)))) hit.add(f.path)
  return hit
}
