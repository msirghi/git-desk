// What the UI asks for, answered from the real repositories.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { Commit, CommitDetail, CommitHit, FileChange, RepoSummary, SyncOp } from '../shared/types.ts'
import { GitError, LOG_FORMAT, fingerprint, git, gitMaybe, parseDiff, parseLog, parseStatus } from './git.ts'
import { isReviewed, pruneReviewed, readConfig, setReviewed } from './store.ts'

export interface RepoRef {
  id: string
  name: string
  path: string
}

const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build', 'target', 'Library'])

/** Repos in one folder: the folder itself if it is a repo, otherwise up to two levels below it. */
function scan(root: string, found: Map<string, RepoRef>) {
  const visit = (dir: string, depth: number) => {
    if (existsSync(join(dir, '.git'))) {
      const id = createHash('sha1').update(dir).digest('hex').slice(0, 10)
      found.set(dir, { id, name: basename(dir), path: dir })
      return
    }
    if (depth === 0) return
    let children: string[] = []
    try {
      children = readdirSync(dir)
    } catch {
      return
    }
    for (const c of children) {
      if (c.startsWith('.') || SKIP.has(c)) continue
      const p = join(dir, c)
      try {
        if (statSync(p).isDirectory()) visit(p, depth - 1)
      } catch {
        /* unreadable entry: skip */
      }
    }
  }
  visit(root, 2)
}

export function listRepos(): RepoRef[] {
  const found = new Map<string, RepoRef>()
  for (const root of readConfig().roots) scan(root, found)
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function countRepos(root: string): number {
  const found = new Map<string, RepoRef>()
  scan(root, found)
  return found.size
}

export function findRepo(id: string): RepoRef {
  const repo = listRepos().find((r) => r.id === id)
  if (!repo) throw new GitError('Repository not found')
  return repo
}

async function baseBranch(path: string): Promise<string> {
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

export async function summarize(repo: RepoRef): Promise<RepoSummary> {
  const base = { id: repo.id, name: repo.name, path: repo.path, lastFetched: lastFetched(repo.path) }
  try {
    const [status, baseName, changes] = await Promise.all([
      git(repo.path, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all']).then(parseStatus),
      baseBranch(repo.path),
      changesOf(repo),
    ])
    return {
      ...base,
      branch: status.branch,
      detached: status.detached,
      base: baseName,
      upstream: status.upstream,
      ahead: status.ahead,
      behind: status.behind,
      changed: status.changed,
      toReview: changes.filter((f) => !f.reviewed).length,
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
      error: e instanceof Error ? e.message : String(e),
    }
  }
}

const MAX_UNTRACKED_BYTES = 512 * 1024

async function untrackedFile(repoPath: string, path: string): Promise<FileChange> {
  const file: FileChange = {
    path,
    status: 'added',
    additions: 0,
    deletions: 0,
    hunks: [],
    binary: false,
    truncated: false,
    key: '',
    reviewed: false,
  }
  // git lists an untracked folder it won't look into (e.g. a nested repo) as "dir/".
  if (path.endsWith('/')) return { ...file, path: path.slice(0, -1), directory: true, key: fingerprint(path) }
  const handle = await open(join(repoPath, path), 'r').catch(() => null)
  if (!handle) return { ...file, key: fingerprint(path) }
  try {
    const { size } = await handle.stat()
    const buf = Buffer.alloc(Math.min(size, MAX_UNTRACKED_BYTES))
    await handle.read(buf, 0, buf.length, 0)
    if (buf.includes(0)) return { ...file, binary: true, key: fingerprint(path + size) }
    const text = buf.toString('utf8')
    const lines = text.replace(/\n$/, '').split('\n')
    return {
      ...file,
      additions: lines.length,
      truncated: size > MAX_UNTRACKED_BYTES || lines.length > 2000,
      hunks: [
        {
          header: `@@ -0,0 +1,${lines.length} @@ new file`,
          lines: lines.slice(0, 2000).map((t, i) => ({ type: 'add' as const, newNo: i + 1, text: t })),
        },
      ],
      key: fingerprint(path + text),
    }
  } finally {
    await handle.close()
  }
}

/** Everything that differs from HEAD: staged, unstaged and untracked. */
export async function changesOf(repo: RepoRef): Promise<FileChange[]> {
  const [diff, untracked] = await Promise.all([
    gitMaybe(repo.path, ['diff', 'HEAD', '--no-color', '--no-ext-diff', '-M', '-U3']),
    git(repo.path, ['ls-files', '--others', '--exclude-standard', '-z']),
  ])
  const files = parseDiff(diff ?? '')
  const extra = untracked.split('\0').filter(Boolean).slice(0, 200)
  // One unreadable file must never hide the whole repository.
  const safe = (p: string) =>
    untrackedFile(repo.path, p).catch((): FileChange => ({
      path: p,
      status: 'added',
      additions: 0,
      deletions: 0,
      hunks: [],
      binary: true,
      truncated: false,
      key: fingerprint(p),
      reviewed: false,
    }))
  files.push(...(await Promise.all(extra.map(safe))))
  for (const f of files) f.reviewed = isReviewed(repo.path, f.path, f.key)
  pruneReviewed(repo.path, files)
  return files.sort((a, b) => a.path.localeCompare(b.path))
}

export function markReviewed(repo: RepoRef, path: string, key: string, value: boolean) {
  setReviewed(repo.path, path, key, value)
}

const HASHLIKE = /^[0-9a-f]{4,40}$/i

function matches(c: Commit, q: string): boolean {
  return c.hash.startsWith(q) || c.message.toLowerCase().includes(q)
}

/** Current branch history, or — with a query — search across all branches. */
export async function commitsOf(repo: RepoRef, query = '', limit = 300): Promise<Commit[]> {
  const q = query.trim().toLowerCase()
  if (!q) return parseLog(await git(repo.path, ['log', '-n', String(limit), LOG_FORMAT]))
  const all = parseLog(await git(repo.path, ['log', '--all', '-n', '5000', LOG_FORMAT]))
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
  const repos = listRepos()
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
  const resolve = () => gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', `${hash}^{commit}`])
  let full = await resolve()
  if (!full) {
    await git(repo.path, ['fetch', '--all'], 120_000)
    full = await resolve()
  }
  if (!full) throw new GitError(`Commit ${hash.slice(0, 7)} not found, even after fetching`)
  await git(repo.path, ['switch', '-c', name, full.trim()])
}
