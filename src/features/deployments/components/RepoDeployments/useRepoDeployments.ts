import { useState } from 'react'

import type { RepoSummary } from '../../../../../shared/types/index.ts'

import { api, useApi } from '../../../../lib/api'

export function useRepoDeployments(repo: RepoSummary) {
  const [refreshes, setRefreshes] = useState(0)
  const request = useApi(
    repo.remote ? () => api.repoDeployments(repo.id, refreshes > 0).then((data) => ({ repoId: repo.id, data })) : null,
    [repo.id, repo.remote, refreshes],
  )
  const data = request.data?.repoId === repo.id ? request.data.data : null
  return {
    data,
    error: request.error ?? data?.error ?? null,
    busy: request.loading,
    refresh: () => setRefreshes((n) => n + 1),
  }
}
