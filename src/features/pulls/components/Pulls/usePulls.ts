import { useState } from 'react'

import type { PullRequest } from '../../../../../shared/types/index.ts'

import { useDeskContext } from '../../../../app/DeskContext'
import { useListNav } from '../../../../lib/useListNav'

import { usePullFilters } from '../../hooks/usePullFilters'

type PullsTab = 'all' | 'review' | 'reviewed' | 'mine'
export function usePulls(repoFilter: string | undefined, tab: PullsTab) {
  const desk = useDeskContext()

  const [refreshing, setRefreshing] = useState(false)
  const { pulls, pullsError } = desk
  const filters = usePullFilters(repoFilter)
  const list = useListNav<HTMLDivElement>({ primary: true })
  const only = filters.apply

  const refresh = async () => {
    setRefreshing(true)
    try {
      await desk.loadPulls(true)
    } finally {
      setRefreshing(false)
    }
  }

  const lists: Record<Exclude<PullsTab, 'all'>, PullRequest[]> = {
    review: pulls ? only(pulls.reviewRequested) : [],
    reviewed: pulls ? only(pulls.reviewed) : [],
    mine: pulls ? only(pulls.mine) : [],
  }
  const count = (t: PullsTab) =>
    t === 'all' ? lists.review.length + lists.reviewed.length + lists.mine.length : lists[t].length
  // "All" leaves out the empty groups; one line says so when every group is empty.
  const shown = tab === 'all' ? (['review', 'reviewed', 'mine'] as const).filter((t) => lists[t].length) : [tab]

  return { refreshing, pulls, pullsError, filters, list, refresh, lists, count, shown }
}
