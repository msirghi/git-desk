import type { BranchPull, RepoSummary } from '../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../lib/api'
import type { Desk } from '../../../../lib/types'
import { pullOfBranch } from './utils'

/** The open pull request from this branch: from the lists already loaded at once, then asked of GitHub. */
export function useBranchPull(desk: Desk, repo: RepoSummary): BranchPull | null {
  const known = pullOfBranch(desk, repo)
  const branch = repo.detached || repo.branch === repo.base ? '' : repo.branch
  const key = `${repo.id}:${branch}`
  const fetchedAt = desk.pulls?.fetchedAt
  const asked = useApi(
    branch && repo.remote ? () => api.branchPull(repo.id, branch).then((pull) => ({ key, pull })) : null,
    [repo.id, repo.remote, branch, key, fetchedAt],
  )
  if (!branch) return null
  if (asked.data?.key === key) return asked.data.pull
  return known
}
