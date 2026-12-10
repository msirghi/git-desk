// Checkpoints: remember the files as they are now (committed or not, new files included),
// then see only what changed since — the agent's next round, not everything again.
// Kept as a commit under refs/git-desk/, outside every branch.
import { randomBytes } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Checkpoint, FileChange } from '../shared/types.ts'
import { git, gitMaybe, parseDiff } from './git.ts'
import type { RepoRef } from './repos.ts'

const REF = 'refs/git-desk/checkpoint'
const WHO = {
  GIT_AUTHOR_NAME: 'Git Desk',
  GIT_AUTHOR_EMAIL: 'git-desk@localhost',
  GIT_COMMITTER_NAME: 'Git Desk',
  GIT_COMMITTER_EMAIL: 'git-desk@localhost',
}

/** A tree of the working copy as it is now, built in a throwaway index. */
export async function snapshot(repo: RepoRef): Promise<string> {
  const index = join(tmpdir(), `git-desk-snap-${randomBytes(6).toString('hex')}`)
  const env = { GIT_INDEX_FILE: index }
  try {
    const head = await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', 'HEAD'])
    if (head) await git(repo.path, ['read-tree', 'HEAD'], 60_000, env)
    await git(repo.path, ['add', '-A'], 120_000, env)
    return (await git(repo.path, ['write-tree'], 60_000, env)).trim()
  } finally {
    await rm(index, { force: true })
  }
}

export async function getCheckpoint(repo: RepoRef): Promise<Checkpoint | null> {
  const out = await gitMaybe(repo.path, ['log', '-1', '--format=%H%x1f%cI', REF, '--'])
  if (!out?.trim()) return null
  const [hash, at] = out.trim().split('\x1f')
  return { hash, at }
}

export async function setCheckpoint(repo: RepoRef): Promise<Checkpoint> {
  const tree = await snapshot(repo)
  const commit = (await git(repo.path, ['commit-tree', tree, '-m', 'Git Desk checkpoint'], 60_000, WHO)).trim()
  await git(repo.path, ['update-ref', REF, commit])
  return (await getCheckpoint(repo))!
}

export async function clearCheckpoint(repo: RepoRef): Promise<void> {
  await gitMaybe(repo.path, ['update-ref', '-d', REF])
}

/** What changed in the files since the checkpoint. */
export async function sinceCheckpoint(repo: RepoRef): Promise<FileChange[]> {
  const cp = await getCheckpoint(repo)
  if (!cp) return []
  const now = await snapshot(repo)
  const out = await git(repo.path, ['diff', '--no-color', '--no-ext-diff', '-M', '-U3', cp.hash, now, '--'])
  return parseDiff(out).map((f) => ({ ...f, reviewed: false }))
}
