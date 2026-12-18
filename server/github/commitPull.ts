// The pull request that brought a commit in, for "blame → PR". GitHub knows it
// (commits/<sha>/pulls); a squash merge's "(#123)" in the subject is the fallback.
import type { CommitPull } from '../../shared/types/index.ts'
import { gh, withHost } from './client.ts'
import { remoteOf } from '../repos/index.ts'
import type { RepoRef } from '../git/index.ts'

const cache = new Map<string, CommitPull | null>()

export async function commitPull(repo: RepoRef, hash: string, subject: string): Promise<CommitPull | null> {
  const remote = await remoteOf(repo)
  if (!remote || !/^[0-9a-f]{7,40}$/.test(hash)) return null
  const key = `${remote.host}/${remote.slug}@${hash}`
  if (cache.has(key)) return cache.get(key) ?? null
  let found: CommitPull | null = null
  try {
    const out = await gh(
      withHost(remote.host, [
        'api',
        `repos/${remote.slug}/commits/${hash}/pulls`,
        '--jq',
        '[.[] | {number, title, state, merged_at, base: .base.repo.full_name}]',
      ]),
      { timeoutMs: 15_000 },
    )
    const list = JSON.parse(out) as {
      number: number
      title: string
      state: string
      merged_at: string | null
      base: string
    }[]
    const pick = list.find((p) => p.merged_at) ?? list[0]
    if (pick)
      found = { host: remote.host, repo: pick.base, number: pick.number, title: pick.title, merged: !!pick.merged_at }
  } catch {
    // no gh, no access: try the subject
  }
  if (!found) {
    const m = /\(#(\d+)\)\s*$/.exec(subject)
    if (m) found = { host: remote.host, repo: remote.slug, number: Number(m[1]), title: subject, merged: true }
  }
  cache.set(key, found)
  return found
}
