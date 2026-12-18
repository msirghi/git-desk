import type { RepoSummary } from '../../../../../../shared/types.ts'

export const DAY = 24 * 3600_000

/** Uncommitted changes nobody touched for a day: easy to forget. */
export const stale = (r: RepoSummary, now = Date.now()) => !!r.changedSince && now - Date.parse(r.changedSince) > DAY

/** A list of strings kept in localStorage; anything else there reads as empty. */
export function readList(key: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return [] // not JSON: start again
  }
}

export type Filter = 'all' | 'changed' | 'behind' | 'favorites' | 'hidden'
