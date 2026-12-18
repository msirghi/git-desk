// The repositories under your folders: found by a walk shared by everyone who asks at once and
// kept for a while, each known by an id made from its path.
import { createHash } from 'node:crypto'
import { access, readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { GitError, gitRun } from '../git/index.ts'
import { readConfig } from '../storage/index.ts'
import type { RepoRef } from '../git/index.ts'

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
