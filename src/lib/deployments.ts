// Deployments shared by the pages that show them: the last answer, and hooks to read them.
import { useState } from 'react'
import type { Deployment, RepoDeploys, RepoSummary } from '../../shared/types/index.ts'
import { api, useApi } from './api'

let memo: { at: number; data: RepoDeploys[] } | null = null
const FRESH_MS = 60_000

/** Every repository's deployments: the last answer at once, asked again when older than a minute. */
export function useAllDeployments(): RepoDeploys[] | null {
  const [fresh] = useState(() => !!memo && Date.now() - memo.at < FRESH_MS)
  const asked = useApi(fresh ? null : () => api.deployments().then((d) => (keepDeployments(d), d)), [])
  return asked.data ?? memo?.data ?? null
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
  const asked = useApi(repo.remote ? () => api.repoDeployments(repo.id).then(marksOf) : null, [repo.id, repo.remote])
  return asked.data ?? NO_MARKS
}

const NO_MARKS = new Map<string, EnvMark[]>()

function marksOf(r: RepoDeploys): Map<string, EnvMark[]> {
  const m = new Map<string, EnvMark[]>()
  const add = (sha: string, mark: EnvMark) => m.set(sha, [...(m.get(sha) ?? []), mark])
  for (const e of r.envs) {
    if (e.current) add(e.current.sha, { name: e.name, state: e.current.state, current: true })
    if (e.latest) add(e.latest.sha, { name: e.name, state: e.latest.state, current: false })
  }
  return m
}
