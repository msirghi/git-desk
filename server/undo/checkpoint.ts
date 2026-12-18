// Checkpoints: remember the files as they are now (committed or not, new files included),
// then see only what changed since — the agent's next round, not everything again.
// Kept as a commit under refs/git-desk/, outside every branch.
import { randomBytes } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Checkpoint, FileChange } from '../../shared/types/index.ts'
import { git, gitOptional, parseDiff, headTree, recoveryRefs, type RepoRef } from '../git/index.ts'
const WHO = {
  GIT_AUTHOR_NAME: 'Reef',
  GIT_AUTHOR_EMAIL: 'git-desk@localhost',
  GIT_COMMITTER_NAME: 'Reef',
  GIT_COMMITTER_EMAIL: 'git-desk@localhost',
}

/** A tree of the working copy as it is now, built in a throwaway index. */
export async function snapshot(repo: RepoRef): Promise<string> {
  const index = join(tmpdir(), `git-desk-snap-${randomBytes(6).toString('hex')}`)
  const env = { GIT_INDEX_FILE: index }
  try {
    const head = await headTree(repo)
    if (head) await git(repo.path, ['read-tree', 'HEAD'], 60_000, env)
    await git(repo.path, ['add', '-A'], 120_000, env)
    return (await git(repo.path, ['write-tree'], 60_000, env)).trim()
  } finally {
    await rm(index, { force: true })
  }
}

export async function getCheckpoint(repo: RepoRef): Promise<Checkpoint | null> {
  const { checkpoint } = await recoveryRefs(repo)
  const hash = await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', checkpoint], [1])
  if (!hash) return null
  const out = await git(repo.path, ['log', '-1', '--format=%H%x1f%cI', hash.trim(), '--'])
  const [id, at] = out.trim().split('\x1f')
  return { hash: id, at }
}

export async function setCheckpoint(repo: RepoRef): Promise<Checkpoint> {
  const tree = await snapshot(repo)
  const commit = (await git(repo.path, ['commit-tree', tree, '-m', 'Reef checkpoint'], 60_000, WHO)).trim()
  await git(repo.path, ['update-ref', (await recoveryRefs(repo)).checkpoint, commit])
  return (await getCheckpoint(repo))!
}

export async function clearCheckpoint(repo: RepoRef): Promise<void> {
  await git(repo.path, ['update-ref', '-d', (await recoveryRefs(repo)).checkpoint])
}

/** What changed in the files since the checkpoint. */
export async function sinceCheckpoint(repo: RepoRef): Promise<FileChange[]> {
  const cp = await getCheckpoint(repo)
  if (!cp) return []
  const now = await snapshot(repo)
  const out = await git(repo.path, [
    'diff',
    '--no-color',
    '--no-ext-diff',
    '--no-textconv',
    '-M',
    '-U3',
    cp.hash,
    now,
    '--',
  ])
  return parseDiff(out).map((f) => ({ ...f, reviewed: false }))
}
