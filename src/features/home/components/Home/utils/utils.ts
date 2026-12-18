import type { RepoSummary } from '../../../../../../shared/types/index.ts'

export const DAY = 24 * 3600_000

/** Uncommitted changes nobody touched for a day: easy to forget. */
export const stale = (r: RepoSummary, now = Date.now()) => !!r.changedSince && now - Date.parse(r.changedSince) > DAY

export type Filter = 'all' | 'changed' | 'behind' | 'favorites' | 'hidden'
