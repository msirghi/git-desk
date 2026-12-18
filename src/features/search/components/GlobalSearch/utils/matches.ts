import type { JiraSettings } from '../../../../../../shared/types/index.ts'
import type { PullLists, PullRequest, RepoSummary } from '../../../../../../shared/types/index.ts'

import { isFavorite } from '../../../../../lib/favorites'
import { issueKeysFor, jiraOn, knownIssues } from '../../../../../lib/jira'

import type { Item } from '../types'

const MAX_REPOS = 6
export const TICKET = /^[A-Za-z][A-Za-z0-9]+-\d+$/

/** Jira issues: the key typed (PROJ-123), or words from the summary of issues seen so far. */
export function matchIssues(q: string, s: JiraSettings | null): Item[] {
  if (!jiraOn(s)) return []
  const exact = issueKeysFor(q, s)
  const known = knownIssues()
  const out: Item[] = exact.map((key) => ({ kind: 'issue', key, issue: known.find((i) => i.key === key) ?? null }))
  if (q.trim().length >= 3 && !/^#?\d+$/.test(q.trim())) {
    const w = q.trim().toLowerCase()
    for (const i of known)
      if (!exact.includes(i.key) && (i.summary.toLowerCase().includes(w) || i.key.toLowerCase().startsWith(w)))
        out.push({ kind: 'issue', key: i.key, issue: i })
  }
  return out.slice(0, 5)
}

export function matchRepos(repos: RepoSummary[], q: string): RepoSummary[] {
  const s = q.toLowerCase()
  const score = (r: RepoSummary) => {
    const name = r.name.toLowerCase()
    if (name === s) return 0
    if (name.startsWith(s)) return 1
    if (name.includes(s)) return 2
    if (r.branch.toLowerCase().includes(s)) return 3
    if (r.path.toLowerCase().includes(s)) return 4
    return -1
  }
  return repos
    .map((r) => ({ r, s: score(r) }))
    .filter((x) => x.s >= 0)
    .sort(
      (a, b) =>
        a.s - b.s || Number(isFavorite(b.r.id)) - Number(isFavorite(a.r.id)) || a.r.name.localeCompare(b.r.name),
    )
    .slice(0, MAX_REPOS)
    .map((x) => x.r)
}

export function matchPulls(pulls: PullLists | null, q: string): PullRequest[] {
  if (!pulls) return []
  const seen = new Map<string, PullRequest>()
  for (const p of [...pulls.reviewRequested, ...pulls.reviewed, ...pulls.mine]) seen.set(`${p.repo}#${p.number}`, p)
  const s = q.toLowerCase().replace(/^#/, '')
  const num = /^\d+$/.test(s) ? Number(s) : null
  return [...seen.values()]
    .filter((p) =>
      num !== null
        ? p.number === num
        : p.title.toLowerCase().includes(s) || p.repo.toLowerCase().includes(s) || p.headRef.toLowerCase().includes(s),
    )
    .slice(0, 5)
}
