import type { RepoSummary } from '../../../../../../shared/types/index.ts'
import type { Desk } from '../../../../../lib/types'

/** Open pull requests in this repository that involve you. */
export function openPullsOf(desk: Desk, repoId: string): number {
  const p = desk.pulls
  if (!p) return 0
  const all = [...p.reviewRequested, ...p.reviewed, ...p.mine].filter((x) => x.localRepoId === repoId)
  return new Set(all.map((x) => `${x.repo}#${x.number}`)).size
}

/** The open pull request from the branch checked out now, when it is one of yours or waits on you. */
export function pullOfBranch(desk: Desk, repo: RepoSummary) {
  const p = desk.pulls
  if (!p || repo.detached) return null
  return (
    [...p.mine, ...p.reviewRequested, ...p.reviewed].find(
      (x) => x.localRepoId === repo.id && x.headRef === repo.branch,
    ) ?? null
  )
}
