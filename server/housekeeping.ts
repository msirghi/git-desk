// The check before a push, the commit message style a repository uses, merged branches
// across every repository, and how long changes have been lying uncommitted.
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { CleanupRepo, CommitStyle } from '../shared/types.ts'
import { listBranches } from './branches.ts'
import { GitError, git } from './git.ts'
import type { RepoRef } from './repos.ts'
import { listRepos, sync } from './repos.ts'
import { runScript, scriptsOf, waitJob } from './scripts.ts'
import { repoSettings } from './store.ts'

/** Push, after the repository's check script passes (Settings → per repository). */
export async function checkedPush(repo: RepoRef): Promise<void> {
  const check = repoSettings(repo.path).prePush
  if (check) {
    if (!scriptsOf(repo).scripts.some((s) => s.name === check))
      throw new GitError(`The check before push, “${check}”, is not a script here any more`)
    const job = await waitJob(runScript(repo, check).id)
    if (job.status !== 'ok') throw new GitError(`${check} failed, so nothing was pushed. Its output is in Scripts.`)
  }
  await sync(repo, 'push')
}

export const TYPES = ['feat', 'fix', 'docs', 'refactor', 'test', 'chore', 'perf', 'build', 'ci', 'style', 'revert']
export const CONVENTIONAL = /^(\w+)(\([^)]*\))?!?: \S/

/** Uses Conventional Commits when most recent commits do (or commitlint is set up). */
export async function commitStyle(repo: RepoRef): Promise<CommitStyle> {
  const subjects = (await git(repo.path, ['log', '-n40', '--no-merges', '--format=%s']).catch(() => ''))
    .split('\n')
    .filter(Boolean)
  const hits = subjects.filter((s) => CONVENTIONAL.test(s))
  const files = await git(repo.path, ['ls-files', '--', 'commitlint.config.*', '.commitlintrc*']).catch(() => '')
  const conventional = !!files.trim() || (subjects.length >= 5 && hits.length / subjects.length >= 0.6)
  const seen = new Set(hits.map((s) => CONVENTIONAL.exec(s)![1]))
  return { conventional, types: [...new Set([...TYPES.filter((t) => seen.has(t)), ...TYPES])].slice(0, 9) }
}

/** Every repository's merged local branches (the ones Delete merged would remove). */
export async function cleanupList(): Promise<CleanupRepo[]> {
  const out: CleanupRepo[] = []
  for (const r of listRepos()) {
    const merged = await listBranches(r)
      .then((l) => l.filter((b) => b.merged && !b.current && !b.base && !b.remote).map((b) => b.name))
      .catch(() => [])
    if (merged.length) out.push({ repoId: r.id, name: r.name, merged })
  }
  return out
}

/** When the oldest of these changed files was last written. */
export async function changedSince(repo: RepoRef, paths: string[]): Promise<string | null> {
  let oldest = Infinity
  for (const p of paths.slice(0, 200)) {
    const s = await stat(join(repo.path, p)).catch(() => null)
    if (s && s.mtimeMs < oldest) oldest = s.mtimeMs
  }
  return Number.isFinite(oldest) ? new Date(oldest).toISOString() : null
}
