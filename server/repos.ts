// What the UI asks for, answered from the real repositories.
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { access, lstat, open, readdir, readlink, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type {
  Commit,
  CommitDetail,
  CommitHit,
  FileChange,
  RepoSummary,
  Stash,
  SyncOp,
  Worktree,
} from '../shared/types.ts'
import {
  GitError,
  LOG_FORMAT,
  fingerprint,
  git,
  gitMaybe,
  gitOptional,
  gitRun,
  parseDiff,
  parseLog,
  parseStatus,
} from './git.ts'
import { isReviewed, pruneReviewed, readConfig, setReviewed, wasReviewed } from './store.ts'
import { headTree, treeHasFile, verifyRef, type RepoRef } from './repository.ts'
import { inTree } from './repoPaths.ts'
export { verifyRef, type RepoRef } from './repository.ts'

const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build', 'target', 'Library'])

/** Repos in one folder: the folder itself if it is a repo, otherwise up to two levels below it. */
async function scan(root: string, found: Map<string, RepoRef>): Promise<void> {
  const visit = async (dir: string, depth: number): Promise<void> => {
    if (await exists(join(dir, '.git'))) {
      found.set(dir, { id: repoId(dir), name: basename(dir), path: dir })
      return
    }
    if (depth === 0) return
    const children = await readdir(dir, { withFileTypes: true }).catch(() => [])
    await Promise.all(
      children.map(async (c) => {
        if (c.name.startsWith('.') || SKIP.has(c.name)) return
        const p = join(dir, c.name)
        // a link to a folder counts as the folder, as before
        const isDir =
          c.isDirectory() ||
          (c.isSymbolicLink() &&
            (await stat(p).then(
              (st) => st.isDirectory(),
              () => false,
            )))
        if (isDir) await visit(p, depth - 1)
      }),
    )
  }
  await visit(root, 2)
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  )

const SCAN_MS = 30_000
let scanned: { roots: string; at: number; repos: readonly RepoRef[] } | null = null
let scanning: { roots: string; done: Promise<readonly RepoRef[]> } | null = null

/**
 * Repositories in the folders from Settings. Scanning walks the disk, so the list is kept
 * for 30 seconds, or until the folders change; `fresh` scans again now. Scans asked for at
 * once share one walk, and none blocks the server while it reads the disk.
 */
export async function listRepos(fresh = false): Promise<readonly RepoRef[]> {
  const roots = readConfig().roots
  const key = roots.join('\0')
  if (!fresh && scanned?.roots === key && Date.now() - scanned.at < SCAN_MS) return scanned.repos
  if (scanning?.roots === key) return scanning.done
  const run = (async () => {
    const found = new Map<string, RepoRef>()
    for (const root of roots) await scan(root, found)
    const repos = [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
    scanned = { roots: key, at: Date.now(), repos }
    return repos
  })()
  scanning = { roots: key, done: run }
  try {
    return await run
  } finally {
    if (scanning?.done === run) scanning = null
  }
}

export async function countRepos(root: string): Promise<number> {
  const found = new Map<string, RepoRef>()
  await scan(root, found)
  return found.size
}

export const repoId = (path: string) => createHash('sha1').update(path).digest('hex').slice(0, 10)

/** origin's address as host + "owner/name" (lower case), e.g. git@github.com:acme/api.git. */
export function parseRemote(url: string): { host: string; slug: string } | null {
  const m =
    /^[\w.-]+@([^:/]+):(?:\d+\/)?([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(url) ??
    /^(?:https?|ssh|git):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(url)
  return m ? { host: m[1].toLowerCase(), slug: m[2].toLowerCase() } : null
}

const remotes = new Map<string, { at: number; value: { host: string; slug: string } | null }>()

export async function remoteOf(repo: RepoRef): Promise<{ host: string; slug: string } | null> {
  const hit = remotes.get(repo.path)
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.value
  const { code, stdout } = await gitRun(repo.path, ['config', '--get', 'remote.origin.url'], { timeoutMs: 10_000 })
  const value = code === 0 ? parseRemote(stdout.trim()) : null // exit 1: no origin
  remotes.set(repo.path, { at: Date.now(), value })
  return value
}

/** A repository by id. One that is new, moved or deleted since the last scan triggers a fresh one. */
export async function findRepo(id: string): Promise<RepoRef> {
  const known = (await listRepos()).find((r) => r.id === id)
  if (known && (await exists(join(known.path, '.git')))) return known
  const repo = (await listRepos(true)).find((r) => r.id === id)
  if (!repo) throw new GitError('Repository not found')
  return repo
}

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
  const full = join(repoPath, path)
  const info = await lstat(full)
  // Git stores a symlink's target string, never the target file's contents.
  if (info.isSymbolicLink()) {
    const target = await readlink(full)
    return {
      ...file,
      additions: 1,
      key: fingerprint(target),
      hunks: [
        {
          header: '@@ -0,0 +1 @@ new symlink',
          lines: [{ type: 'add', newNo: 1, text: target }],
        },
      ],
    }
  }
  if (!info.isFile()) return { ...file, binary: true, key: fingerprint(path) }
  const handle = await open(inTree({ path: repoPath }, path), 'r').catch(() => null)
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
  const head = await headTree(repo)
  const base =
    head ?? (await git(repo.path, ['hash-object', '-w', '-t', 'tree', '--stdin'], 20_000, undefined, '')).trim()
  const [diff, untracked] = await Promise.all([
    git(repo.path, ['diff', base, '--no-color', '--no-ext-diff', '-M', '-U3']),
    git(repo.path, ['ls-files', '--others', '--exclude-standard', '-z']),
  ])
  const files = parseDiff(diff)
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
  for (const f of files) {
    f.reviewed = isReviewed(repo.path, f.path, f.key)
    f.changedSinceReview = !f.reviewed && wasReviewed(repo.path, f.path)
  }
  // When each file last changed: "Latest first" shows what an agent touched just now.
  await Promise.all(
    files.map((f) =>
      stat(join(repo.path, f.path)).then(
        (s) => (f.modifiedAt = s.mtime.toISOString()),
        () => {},
      ),
    ),
  )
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

/** Branches, tags and remotes; not stashes or Reef's own checkpoints. */
const EVERY_BRANCH = [
  '--exclude=refs/stash',
  '--exclude=refs/git-desk/*',
  '--exclude=refs/worktree/git-desk/*',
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

// ---- discard, compare, stash, worktrees ---------------------------------------------

/** Puts one changed file back as it is in HEAD; a new file is deleted. */
export async function discardFile(repo: RepoRef, path: string): Promise<void> {
  const file = (await changesOf(repo)).find((f) => f.path === path)
  if (!file) throw new GitError('That file has no changes')
  if (file.directory) throw new GitError('This is a whole folder (or a nested repository): delete it yourself')
  const head = await headTree(repo)
  for (const p of [file.path, file.oldPath].filter((x): x is string => !!x)) {
    if (head && (await treeHasFile(repo, head, p))) {
      await git(repo.path, ['--literal-pathspecs', 'restore', '--source=HEAD', '--staged', '--worktree', '--', p])
    } else {
      await git(repo.path, ['--literal-pathspecs', 'rm', '-r', '--cached', '--quiet', '--ignore-unmatch', '--', p])
      await git(repo.path, ['--literal-pathspecs', 'clean', '-f', '-q', '--', p])
    }
  }
}

/** Differences between two points; without `to`, up to the files as they are now. */
export async function compare(repo: RepoRef, from: string, to: string): Promise<FileChange[]> {
  const a = await verifyRef(repo, from)
  const range = to.trim() ? [a, await verifyRef(repo, to)] : [a]
  const out = await git(repo.path, ['diff', '--no-color', '--no-ext-diff', '-M', '-U3', ...range, '--'])
  return parseDiff(out)
}

export async function stashes(repo: RepoRef): Promise<Stash[]> {
  const out = await git(repo.path, ['stash', 'list', '--format=%gd%x1f%s%x1f%cI'])
  return out
    .split('\n')
    .filter(Boolean)
    .map((line, index) => {
      const [, message, date] = line.split('\x1f')
      return { index, message, date }
    })
}

const stashRef = (index: number) => {
  if (!Number.isInteger(index) || index < 0) throw new GitError('Bad stash')
  return `stash@{${index}}`
}

export async function stashDiff(repo: RepoRef, index: number): Promise<FileChange[]> {
  const ref = stashRef(index)
  const args = ['stash', 'show', '-p', '--no-color', '--no-ext-diff', '-M']
  const out =
    (await gitMaybe(repo.path, [...args, '--include-untracked', ref])) ?? (await git(repo.path, [...args, ref]))
  return parseDiff(out)
}

export async function stashAction(repo: RepoRef, index: number, action: 'apply' | 'pop' | 'drop'): Promise<void> {
  await git(repo.path, ['stash', action, stashRef(index)])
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
