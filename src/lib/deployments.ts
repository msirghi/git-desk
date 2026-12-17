// Deployments shared by the pages that show them: the last answer, and hooks to read them.
import { useEffect, useState } from 'react'
import type { Deployment, RepoDeploys, RepoSummary } from '../../shared/types.ts'
import { api } from './api'

let memo: { at: number; data: RepoDeploys[] } | null = null
const FRESH_MS = 60_000

/** Every repository's deployments: the last answer at once, asked again when older than a minute. */
export function useAllDeployments(): RepoDeploys[] | null {
  const [data, setData] = useState(memo?.data ?? null)
  useEffect(() => {
    if (memo && Date.now() - memo.at < FRESH_MS) return
    let stale = false
    api.deployments().then(
      (d) => {
        keepDeployments(d)
        if (!stale) setData(d)
      },
      () => {},
    )
    return () => {
      stale = true
    }
  }, [])
  return data
}

export const cachedDeployments = () => memo?.data ?? null
export function keepDeployments(data: RepoDeploys[]) {
  memo = { at: Date.now(), data }
}

export interface EnvMark {
  name: string
  state: Deployment['state']
  /** What runs there now (else a newer deployment that failed or is running). */
  current: boolean
}

/** Commits that are deployed somewhere, by full hash: to mark them in the history. */
export function useEnvMarks(repo: RepoSummary): Map<string, EnvMark[]> {
  const [marks, setMarks] = useState(() => new Map<string, EnvMark[]>())
  useEffect(() => {
    if (!repo.remote) return
    let stale = false
    api.repoDeployments(repo.id).then(
      (r) => {
        if (stale) return
        const m = new Map<string, EnvMark[]>()
        const add = (sha: string, mark: EnvMark) => m.set(sha, [...(m.get(sha) ?? []), mark])
        for (const e of r.envs) {
          if (e.current) add(e.current.sha, { name: e.name, state: e.current.state, current: true })
          if (e.latest) add(e.latest.sha, { name: e.name, state: e.latest.state, current: false })
        }
        setMarks(m)
      },
      () => {},
    )
    return () => {
      stale = true
    }
  }, [repo.id, repo.remote])
  return marks
}
