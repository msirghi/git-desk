// Automatic snapshots: every few minutes (Settings), a copy of the changed files is kept
// outside every branch (refs/git-desk/snapshots). Any file can go back to how it was then.
import type { FileChange, Snapshot } from '../shared/types.ts'
import { snapshot } from './checkpoint.ts'
import { GitError, git, gitMaybe, parseDiff } from './git.ts'
import { checkPath } from './files.ts'
import type { RepoRef } from './repos.ts'
import { listRepos } from './repos.ts'
import { readConfig } from './store.ts'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const REF = 'refs/git-desk/snapshots'
const KEEP = 200
const WHO = {
  GIT_AUTHOR_NAME: 'Git Desk',
  GIT_AUTHOR_EMAIL: 'git-desk@localhost',
  GIT_COMMITTER_NAME: 'Git Desk',
  GIT_COMMITTER_EMAIL: 'git-desk@localhost',
}
const HASH = /^[0-9a-f]{40}$/

/** Takes a snapshot when the files differ from HEAD and from the last snapshot. Returns it, or null. */
export async function takeSnapshot(repo: RepoRef): Promise<Snapshot | null> {
  const tree = await snapshot(repo)
  const head = (await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', 'HEAD^{tree}']))?.trim()
  if (tree === head) return null
  const last = (await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', REF]))?.trim()
  if (last && (await git(repo.path, ['rev-parse', `${last}^{tree}`])).trim() === tree) return null
  const files = head
    ? (await git(repo.path, ['diff', '--name-only', head, tree])).split('\n').filter(Boolean).length
    : 0
  const count = last ? Number((await git(repo.path, ['rev-list', '--count', REF])).trim()) : 0
  // past KEEP, start a new chain: the old snapshots are dropped
  const parent = last && count < KEEP ? ['-p', last] : []
  const commit = (
    await git(repo.path, ['commit-tree', tree, ...parent, '-m', `Git Desk snapshot\n\nfiles: ${files}`], 60_000, WHO)
  ).trim()
  await git(repo.path, ['update-ref', REF, commit])
  return (await snapshotsOf(repo, 1))[0] ?? null
}

export async function snapshotsOf(repo: RepoRef, limit = 100): Promise<Snapshot[]> {
  const out = await gitMaybe(repo.path, ['log', `-n${limit}`, '--format=%H%x1f%cI%x1f%b%x1e', REF, '--'])
  if (!out) return []
  return out
    .split('\x1e')
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => {
      const [hash, at, b] = r.split('\x1f')
      return { hash, at, files: Number(/files: (\d+)/.exec(b ?? '')?.[1] ?? 0) }
    })
}

async function known(repo: RepoRef, hash: string) {
  if (!HASH.test(hash)) throw new GitError('Unknown snapshot')
  const list = await snapshotsOf(repo, KEEP)
  if (!list.some((s) => s.hash === hash)) throw new GitError('Unknown snapshot')
}

/** What differs between the snapshot and the files now. */
export async function snapshotDiff(repo: RepoRef, hash: string): Promise<FileChange[]> {
  await known(repo, hash)
  const now = await snapshot(repo)
  const out = await git(repo.path, ['diff', '--no-color', '--no-ext-diff', '-M', '-U3', hash, now, '--'])
  return parseDiff(out).map((f) => ({ ...f, reviewed: false }))
}

/** What was there just before this snapshot: the one before it, or the last commit. */
async function stepBase(repo: RepoRef, hash: string): Promise<string> {
  const parent = (await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', `${hash}^`]))?.trim()
  return parent || 'HEAD'
}

const stepPatch = async (repo: RepoRef, hash: string) =>
  git(repo.path, ['diff', '--no-color', '--no-ext-diff', '--binary', '-U3', await stepBase(repo, hash), hash, '--'])

/** One step of the timeline: what changed between the snapshot before and this one. */
export async function snapshotStep(repo: RepoRef, hash: string): Promise<FileChange[]> {
  await known(repo, hash)
  return parseDiff(await stepPatch(repo, hash)).map((f) => ({ ...f, reviewed: false }))
}

/** Takes back one step: its changes come out of the files now, the later ones stay. */
export async function undoStep(repo: RepoRef, hash: string): Promise<void> {
  await known(repo, hash)
  const patch = await stepPatch(repo, hash)
  if (!patch.trim()) throw new GitError('This step changed nothing')
  // keep what is there now, so the undo itself can be undone from the next snapshot
  await takeSnapshot(repo).catch(() => null)
  const dir = await mkdtemp(join(tmpdir(), 'git-desk-step-'))
  const file = join(dir, 'step.patch')
  try {
    await writeFile(file, patch)
    try {
      await git(repo.path, ['apply', '-R', '--whitespace=nowarn', file])
    } catch {
      throw new GitError(
        'The same lines changed again after this step, so it can’t be taken back as a whole. Restore the files one by one instead.',
      )
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/** Puts one file back as it was in the snapshot (deletes it when it didn't exist then). */
export async function restoreFromSnapshot(repo: RepoRef, hash: string, path: string): Promise<void> {
  await known(repo, hash)
  checkPath(path)
  // keep what is there now, so this can be undone from the next snapshot
  await takeSnapshot(repo).catch(() => null)
  const there = await gitMaybe(repo.path, ['cat-file', '-e', `${hash}:${path}`])
  if (there === null) await rm(join(repo.path, path), { force: true })
  else await git(repo.path, ['restore', `--source=${hash}`, '--worktree', '--', path])
}

let timer: NodeJS.Timeout | null = null
let running = false

async function snapAll() {
  if (running) return
  running = true
  try {
    for (const r of listRepos()) await takeSnapshot(r).catch(() => null)
  } finally {
    running = false
  }
}

export function scheduleSnapshots() {
  if (timer) clearInterval(timer)
  timer = null
  const minutes = readConfig().snapshotEvery
  if (minutes > 0) {
    timer = setInterval(() => void snapAll(), minutes * 60_000)
    timer.unref()
  }
}
