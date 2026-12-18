import { useEffect, useState } from 'react'

import { api, useApi } from '../../../../lib/api'
import { cachedDeployments, keepDeployments } from '../../../../lib/deployments'
import { usePageKeys } from '../../../../lib/usePageKeys'

export function useDeployments(repoFilter: string | undefined, onBack: () => void) {
  usePageKeys({ u: onBack })
  const [cached] = useState(cachedDeployments)
  const [refreshes, setRefreshes] = useState(0)
  const { data, error, loading } = useApi(() => api.deployments(refreshes > 0), [refreshes])
  useEffect(() => {
    if (data) keepDeployments(data)
  }, [data])
  const list = error ? [] : loading && refreshes > 0 ? null : (data ?? cached)
  const shown = (list ?? []).filter((r) => !repoFilter || r.repo.toLowerCase() === repoFilter.toLowerCase())
  return {
    list,
    error,
    deployed: shown.filter((r) => r.envs.length),
    failed: shown.filter((r) => r.error),
    none: shown.filter((r) => !r.envs.length && !r.error),
    refresh: () => setRefreshes((n) => n + 1),
  }
}
