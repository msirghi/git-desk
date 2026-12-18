// A repository at a glance: its branch, what is ahead and behind, what changed and since when,
// and its worktrees.
import { readFileSync, statSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { RepoSummary, Worktree } from '../../shared/types/index.ts'
import { git, gitMaybe, parseStatus } from '../git/index.ts'
import type { RepoRef } from '../git/index.ts'
import { changesOf } from './changes.ts'
import { listRepos, remoteOf, repoId } from './scan.ts'

export async function baseBranch(path: string): Promise<string> {
  const head = await gitMaybe(path, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])
  if (head) return head.trim().replace(/^origin\//, '')
  for (const b of ['main', 'master', 'develop']) {
    if (await gitMaybe(path, ['rev-parse', '--verify', '--quiet', `refs/heads/${b}`])) return b
  }
  return 'main'
}

function lastFetched(path: string): string | null {
  try {
    return statSync(join(path, '.git', 'FETCH_HEAD')).mtime.toISOString()
  } catch {
    return null
  }
}

/** A linked worktree's .git is a file, "gitdir: <main>/.git/worktrees/<name>": the main repository's id. */
function worktreeOf(path: string): string | undefined {
  try {
    const git = join(path, '.git')
    if (statSync(git).isDirectory()) return undefined
    const dir = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(git, 'utf8'))?.[1]
    const main = dir && /^(.*)[/\\]\.git[/\\]worktrees[/\\][^/\\]+$/.exec(dir)?.[1]
    return main ? repoId(main) : undefined
  } catch {
    return undefined
  }
}

export async function summarize(repo: RepoRef): Promise<RepoSummary> {
  const base = {
    id: repo.id,
    name: repo.name,
    path: repo.path,
    lastFetched: lastFetched(repo.path),
    worktreeOf: worktreeOf(repo.path),
  }
  try {
    const [status, baseName, changes, remote] = await Promise.all([
      git(repo.path, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all']).then(parseStatus),
      baseBranch(repo.path),
      changesOf(repo),
      remoteOf(repo),
    ])
    const originBase = `refs/remotes/origin/${baseName}`
    const baseBehind =
      status.branch !== baseName && !status.detached
        ? Number((await gitMaybe(repo.path, ['rev-list', '--count', `HEAD..${originBase}`]))?.trim() || 0)
        : 0
    return {
      ...base,
      baseBehind,
      branch: status.branch,
      detached: status.detached,
      base: baseName,
      upstream: status.upstream,
      ahead: status.ahead,
      behind: status.behind,
      changed: status.changed,
      toReview: changes.filter((f) => !f.reviewed).length,
      added: changes.reduce((n, f) => n + f.additions, 0),
      removed: changes.reduce((n, f) => n + f.deletions, 0),
      remote: remote?.slug ?? null,
      remoteHost: remote?.host ?? null,
      changedSince: await changedSince(
        repo,
        changes.filter((f) => f.status !== 'deleted').map((f) => f.path),
      ),
    }
  } catch (e) {
    return {
      ...base,
      branch: '?',
      detached: false,
      base: 'main',
      upstream: null,
      ahead: 0,
      behind: 0,
      changed: 0,
      toReview: 0,
      added: 0,
      removed: 0,
      remote: null,
      error: e instanceof Error ? e.message : String(e),
    }
  }
}

export async function worktrees(repo: RepoRef): Promise<Worktree[]> {
  const out = await git(repo.path, ['worktree', 'list', '--porcelain'])
  const known = new Set((await listRepos()).map((r) => r.id))
  return out
    .split('\n\n')
    .filter(Boolean)
    .map((block) => {
      const field = (k: string) =>
        block
          .split('\n')
          .find((l) => l.startsWith(`${k} `))
          ?.slice(k.length + 1)
      const path = field('worktree') ?? ''
      const id = repoId(path)
      return {
        path,
        branch: field('branch')?.replace(/^refs\/heads\//, '') ?? null,
        head: (field('HEAD') ?? '').slice(0, 7),
        current: path === repo.path,
        repoId: known.has(id) ? id : undefined,
      }
    })
}

/** When the oldest of these changed files was last written. */
async function changedSince(repo: RepoRef, paths: string[]): Promise<string | null> {
  let oldest = Infinity
  for (const p of paths.slice(0, 200)) {
    const s = await stat(join(repo.path, p)).catch(() => null)
    if (s && s.mtimeMs < oldest) oldest = s.mtimeMs
  }
  return Number.isFinite(oldest) ? new Date(oldest).toISOString() : null
}
