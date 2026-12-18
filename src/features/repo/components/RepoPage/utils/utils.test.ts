import { describe, expect, it } from 'vitest'

import type { PullRequest, RepoSummary } from '../../../../../../shared/types/index.ts'
import type { Desk } from '../../../../../lib/types'
import { openPullsOf, pullOfBranch } from './utils'

const pr = (o: Partial<PullRequest>) =>
  ({ repo: 'acme/api', number: 1, localRepoId: 'r1', headRef: 'x', ...o }) as PullRequest
const desk = (lists: Partial<Record<'mine' | 'reviewRequested' | 'reviewed', PullRequest[]>> | null) =>
  ({ pulls: lists && { mine: [], reviewRequested: [], reviewed: [], ...lists } }) as unknown as Desk
const repo = (o: Partial<RepoSummary>) => ({ id: 'r1', branch: 'feat', detached: false, ...o }) as RepoSummary

describe('openPullsOf', () => {
  it('counts each pull request of the repository once, from every list', () => {
    const d = desk({
      mine: [pr({ number: 1 })],
      reviewed: [pr({ number: 1 }), pr({ number: 2 })],
      reviewRequested: [pr({ number: 3, localRepoId: 'other' })],
    })
    expect(openPullsOf(d, 'r1')).toBe(2)
  })
  it('is 0 before the lists load', () => {
    expect(openPullsOf(desk(null), 'r1')).toBe(0)
  })
})

describe('pullOfBranch', () => {
  it("finds the pull request from the branch that's checked out", () => {
    const mine = pr({ number: 7, headRef: 'feat' })
    expect(pullOfBranch(desk({ mine: [pr({ headRef: 'main' }), mine] }), repo({}))).toBe(mine)
  })
  it('is null on a detached HEAD or with no match', () => {
    const d = desk({ mine: [pr({ headRef: 'feat' })] })
    expect(pullOfBranch(d, repo({ detached: true }))).toBeNull()
    expect(pullOfBranch(d, repo({ branch: 'other' }))).toBeNull()
  })
})
