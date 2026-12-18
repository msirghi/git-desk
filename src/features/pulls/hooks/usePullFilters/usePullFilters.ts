import { useState } from 'react'

import type { PullRequest } from '../../../../../shared/types/index.ts'

import { asObject, readStored, writeStored } from '../../../../lib/storage'

export type ChecksFilter = 'any' | 'failure' | 'pending' | 'success'
export interface PullFilters {
  repo: string
  author: string
  checks: ChecksFilter
  drafts: boolean
}

const KEY = 'git-desk:pull-filters'
const EMPTY: PullFilters = { repo: '', author: '', checks: 'any', drafts: true }

const saved = (): PullFilters => ({ ...EMPTY, ...readStored<Partial<PullFilters>>(KEY, {}, { parse: asObject }) })

/** Filters for the pull request lists, kept in this browser. */
export function usePullFilters(repoFilter?: string) {
  const [f, setF] = useState<PullFilters>(saved)
  const set = (patch: Partial<PullFilters>) =>
    setF((cur) => {
      const next = { ...cur, ...patch }
      writeStored(KEY, next)
      return next
    })
  const repo = repoFilter ?? f.repo
  const apply = (list: PullRequest[]) =>
    list.filter(
      (p) =>
        (!repo || p.repo.toLowerCase() === repo.toLowerCase()) &&
        (!f.author || p.author === f.author) &&
        (f.checks === 'any' || p.checks === f.checks) &&
        (f.drafts || !p.draft),
    )
  const active = !!f.repo || !!f.author || f.checks !== 'any' || !f.drafts
  return { f, set, apply, active, reset: () => set(EMPTY) }
}
