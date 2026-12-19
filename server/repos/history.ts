// Commits: the history, one commit in full, search across every repository; and the changes
// to it, fetch, pull, push and new branches.
import type { Commit, CommitDetail, CommitHit, SyncOp } from '../../shared/types/index.ts'
import {
  GitError,
  LEGACY_REF_PREFIXES,
  LOG_FORMAT,
  git,
  gitMaybe,
  gitOptional,
  parseDiff,
  parseLog,
  parseStatus,
} from '../git/index.ts'
import type { RepoRef } from '../git/index.ts'
import { listRepos } from './scan.ts'

const HASHLIKE = /^[0-9a-f]{4,40}$/i

function matches(c: Commit, q: string): boolean {
  return c.hash.startsWith(q) || c.message.toLowerCase().includes(q)
}

/** Branches, tags and remotes; not stashes or Reef's own checkpoints. */
const EVERY_BRANCH = [
  '--exclude=refs/stash',
  '--exclude=refs/reef/*',
  '--exclude=refs/worktree/reef/*',
  ...LEGACY_REF_PREFIXES.map((p) => `--exclude=${p}*`),
  '--all',
]

/** Current branch history, or — with a query — search across all branches. */
export async function commitsOf(repo: RepoRef, query = '', limit = 300, allBranches = false): Promise<Commit[]> {
  const q = query.trim().toLowerCase()
  if (!q)
    return parseLog(
      await git(repo.path, [
        'log',
        ...(allBranches ? [...EVERY_BRANCH, '--topo-order'] : []),
        '-n',
        String(limit),
        LOG_FORMAT,
      ]),
    )
  const all = parseLog(await git(repo.path, ['log', ...EVERY_BRANCH, '-n', '5000', LOG_FORMAT]))
  const hits = all.filter((c) => matches(c, q)).slice(0, limit)
  if (!hits.length && HASHLIKE.test(q)) {
    // Older than the last 5000 commits: ask git directly.
    const exact = await gitMaybe(repo.path, ['log', '-n', '1', LOG_FORMAT, `${q}^{commit}`, '--'])
    if (exact) return parseLog(exact)
  }
  return hits
}

/** Full message, parents and the diff of one commit. */
export async function commitDetail(repo: RepoRef, hash: string): Promise<CommitDetail> {
  if (!HASHLIKE.test(hash)) throw new GitError('Not a commit hash')
  const ref = `${hash}^{commit}`
  const [meta, diff] = await Promise.all([
    git(repo.path, ['show', '-s', '--format=%H%x1f%P%x1f%B', ref, '--']),
    git(repo.path, [
      'show',
      '--format=',
      '--no-color',
      '--no-ext-diff',
      '--no-textconv',
      '-M',
      '-U3',
      '--diff-merges=first-parent',
      ref,
      '--',
    ]),
  ])
  const [full, parents, message] = meta.split('\x1f')
  return {
    hash: full.trim(),
    message: message.trim(),
    parents: parents.trim().split(' ').filter(Boolean),
    files: parseDiff(diff),
  }
}

export async function searchAll(query: string): Promise<CommitHit[]> {
  const repos = await listRepos()
  const results = await Promise.all(
    repos.map(async (r) => {
      const commits = await commitsOf(r, query, 6).catch(() => [])
      return commits.map((commit) => ({ repoId: r.id, repoName: r.name, commit }))
    }),
  )
  return results.flat().slice(0, 40)
}

export async function sync(repo: RepoRef, op: SyncOp): Promise<void> {
  if (op === 'fetch') {
    await git(repo.path, ['fetch', '--all', '--prune'], 120_000)
    return
  }
  const status = parseStatus(
    await git(repo.path, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all']),
  )
  if (status.detached) throw new GitError('HEAD is detached: switch to a branch first')
  if (op === 'pull') {
    if (!status.upstream) throw new GitError(`${status.branch} has no upstream branch to pull from`)
    await git(repo.path, ['pull', '--ff-only'], 120_000)
    return
  }
  if (status.upstream) await git(repo.path, ['push'], 120_000)
  else await git(repo.path, ['push', '-u', 'origin', 'HEAD'], 120_000)
}

export async function createBranch(repo: RepoRef, name: string, hash: string): Promise<void> {
  if (!HASHLIKE.test(hash)) throw new GitError('Not a commit hash')
  if (!name || name.startsWith('-')) throw new GitError('Branch name cannot start with “-”')
  await git(repo.path, ['check-ref-format', '--branch', name]).catch(() => {
    throw new GitError(`“${name}” is not a valid branch name`)
  })
  const resolve = () => gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', `${hash}^{commit}`], [1])
  let full = await resolve()
  if (!full) {
    await git(repo.path, ['fetch', '--all'], 120_000)
    full = await resolve()
  }
  if (!full) throw new GitError(`Commit ${hash.slice(0, 7)} not found, even after fetching`)
  await git(repo.path, ['switch', '-c', name, full.trim()])
}
