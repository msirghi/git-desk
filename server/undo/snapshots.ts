// Automatic snapshots: every few minutes (Settings), a copy of the changed files is kept
// outside every branch (refs/reef/snapshots). Any file can go back to how it was then.
import type { FileChange, Snapshot } from '../../shared/types/index.ts'
import { snapshot } from './checkpoint.ts'
import {
  GitError,
  NO_HOOKS,
  git,
  gitOptional,
  parseDiff,
  treeEntry,
  headTree,
  mutateRepository,
  recoveryRefs,
  type RepoRef,
  inBackground,
  ownedByMe,
  backgroundAllowed,
} from '../git/index.ts'
import { listRepos } from '../repos/index.ts'
import { readConfig } from '../storage/index.ts'
import { lstat, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const KEEP = 200
const WHO = {
  GIT_AUTHOR_NAME: 'Reef',
  GIT_AUTHOR_EMAIL: 'reef@localhost',
  GIT_COMMITTER_NAME: 'Reef',
  GIT_COMMITTER_EMAIL: 'reef@localhost',
}
const HASH = /^[0-9a-f]{40}$/

/** Each snapshot has its own ref. Its parent contains only the preceding tree, so
 * removing old refs also makes old snapshot objects eligible for Git's garbage collection. */
async function historyRefs(repo: RepoRef, history: string): Promise<{ ref: string; hash: string }[]> {
  const out = await git(repo.path, ['for-each-ref', '--sort=-refname', '--format=%(refname) %(objectname)', history])
  return out
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [ref, hash] = line.split(' ')
      return { ref, hash }
    })
}

const historyRef = (history: string, index: number) => history + String(index).padStart(12, '0')

/** Takes a snapshot when the files differ from HEAD and from the last snapshot. Returns it, or null. */
export async function takeSnapshot(repo: RepoRef, force = false): Promise<Snapshot | null> {
  const { snapshots: ref, history } = await recoveryRefs(repo)
  const tree = await snapshot(repo)
  const head = await headTree(repo)
  if (tree === head && !force) return null
  const last = (await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', ref], [1]))?.trim()
  const previousTree = last ? (await git(repo.path, ['rev-parse', `${last}^{tree}`])).trim() : null
  if (previousTree === tree) return null
  const base =
    previousTree ||
    head ||
    (await git(repo.path, ['hash-object', '-w', '-t', 'tree', '--stdin'], 20_000, undefined, '')).trim()
  const files = (await git(repo.path, ['diff', '--name-only', '-z', head || base, tree]))
    .split('\0')
    .filter(Boolean).length
  const parent = (await git(repo.path, ['commit-tree', base, '-m', 'Reef snapshot base'], 60_000, WHO)).trim()
  const refs = await historyRefs(repo, history)
  const updates: string[] = []
  // Migrate the old linked history once, preserving the hashes of its recent snapshots.
  let index = refs.length ? Number(refs[0].ref.slice(history.length)) : 0
  if (!refs.length && last) {
    const legacy = await snapshotsOf(repo, KEEP - 1)
    for (const entry of legacy.reverse()) updates.push(`create ${historyRef(history, ++index)} ${entry.hash}`)
  }
  const commit = (
    await git(
      repo.path,
      ['commit-tree', tree, '-p', parent, '-m', `Reef snapshot\n\nfiles: ${files}\nsequence: ${index + 1}`],
      60_000,
      WHO,
    )
  ).trim()
  updates.push(`create ${historyRef(history, ++index)} ${commit}`)
  updates.push(`update ${ref} ${commit} ${last || '0'.repeat(40)}`)
  for (const entry of refs.slice(KEEP - 1)) updates.push(`delete ${entry.ref} ${entry.hash}`)
  // Publish both the latest snapshot and its history entry together, or neither.
  await git(repo.path, [...NO_HOOKS, 'update-ref', '--stdin'], 60_000, undefined, updates.join('\n') + '\n')
  return (await snapshotsOf(repo, 1))[0] ?? null
}

export async function snapshotsOf(repo: RepoRef, limit = KEEP): Promise<Snapshot[]> {
  const { snapshots: ref, history } = await recoveryRefs(repo)
  const count = Math.min(limit, KEEP)
  if (count <= 0) return []
  const refs = await historyRefs(repo, history)
  const args = ['log', `-n${count}`, '--format=%H%x1f%cI%x1f%b%x1e']
  // Older installations used a linked chain under REF; keep reading it until migration.
  const out = refs.length
    ? await git(repo.path, [...args, '--no-walk=unsorted', ...refs.slice(0, count).map((r) => r.hash), '--'])
    : await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', ref], [1]).then((hash) =>
        hash ? git(repo.path, [...args, hash.trim(), '--']) : null,
      )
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
  const out = await git(repo.path, [
    'diff',
    '--no-color',
    '--no-ext-diff',
    '--no-textconv',
    '-M',
    '-U3',
    hash,
    now,
    '--',
  ])
  return parseDiff(out).map((f) => ({ ...f, reviewed: false }))
}

/** What was there just before this snapshot: the one before it, or the last commit. */
async function stepBase(repo: RepoRef, hash: string): Promise<string> {
  const parent = (await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', `${hash}^`], [1]))?.trim()
  if (parent) return parent
  throw new GitError('This older snapshot has no recorded base. Restore individual files instead.')
}

const stepPatch = async (repo: RepoRef, hash: string) =>
  git(repo.path, [
    'diff',
    '--no-color',
    '--no-ext-diff',
    '--no-textconv',
    '--binary',
    '-U3',
    await stepBase(repo, hash),
    hash,
    '--',
  ])

/** One step of the timeline: what changed between the snapshot before and this one. */
export async function snapshotStep(repo: RepoRef, hash: string): Promise<FileChange[]> {
  await known(repo, hash)
  return parseDiff(await stepPatch(repo, hash)).map((f) => ({ ...f, reviewed: false }))
}

/** A restoration must never change an existing file that the backup did not capture. */
async function verifyBackup(repo: RepoRef, paths: string[]) {
  const { snapshots: ref } = await recoveryRefs(repo)
  for (const path of new Set(paths)) {
    const full = treeEntry(repo, path)
    const existing = await lstat(full).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null
      throw error
    })
    if (!existing) continue
    if (existing.isDirectory()) throw new GitError('Restore a single file, not a directory')
    if (!(await git(repo.path, ['--literal-pathspecs', 'ls-tree', '-z', ref, '--', path])))
      throw new GitError('The current file was not included in the backup snapshot')
  }
}

/** Takes back one step: its changes come out of the files now, the later ones stay. */
export async function undoStep(repo: RepoRef, hash: string): Promise<void> {
  await known(repo, hash)
  const patch = await stepPatch(repo, hash)
  if (!patch.trim()) throw new GitError('This step changed nothing')
  // keep what is there now, so the undo itself can be undone from the next snapshot
  await takeSnapshot(repo, true)
  await verifyBackup(
    repo,
    parseDiff(patch).flatMap((f) => (f.oldPath ? [f.path, f.oldPath] : [f.path])),
  )
  const dir = await mkdtemp(join(tmpdir(), 'reef-step-'))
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
  // keep what is there now, so this can be undone from the next snapshot
  const full = treeEntry(repo, path)
  await takeSnapshot(repo, true)
  await verifyBackup(repo, [path])
  const there = await git(repo.path, ['--literal-pathspecs', 'ls-tree', '-z', hash, '--', path])
  if (there.startsWith('040000 tree ') || there.startsWith('160000 commit '))
    throw new GitError('Restore a single file, not a directory or submodule')
  if (!there) await rm(full, { force: true })
  else await git(repo.path, ['--literal-pathspecs', 'restore', `--source=${hash}`, '--worktree', '--', path])
}

let timer: NodeJS.Timeout | null = null
let running = false

async function snapAll() {
  if (running) return
  running = true
  try {
    for (const r of await listRepos())
      if ((await ownedByMe(r)) && backgroundAllowed(r.path))
        await mutateRepository(r, () => takeSnapshot(r)).catch(() => null)
  } finally {
    running = false
  }
}

export function scheduleSnapshots() {
  if (timer) clearInterval(timer)
  timer = null
  const minutes = readConfig().snapshotEvery
  if (minutes > 0) {
    timer = inBackground(() => setInterval(() => void snapAll(), minutes * 60_000))
    timer.unref()
  }
}
