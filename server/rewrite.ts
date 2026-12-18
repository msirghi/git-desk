// Changing history: cherry-pick and revert one commit, create a stash, and an interactive
// rebase planned with the mouse (order, squash, fixup, drop, reword) and run without an editor.
import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RebaseStep } from '../shared/types.ts'
import { GitError, git, gitOptional } from './git.ts'
import { gitPath, verifyRef, type RepoRef } from './repository.ts'
import { checkPath } from './repoPaths.ts'

const NO_EDITOR = { GIT_EDITOR: 'true' }

export async function busy(repo: RepoRef): Promise<boolean> {
  for (const p of ['rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'])
    if (existsSync(await gitPath(repo, p))) return true
  return false
}

/** Runs a history command; stopping on conflicts is not an error: the Changes tab shows them. */
async function stoppable(
  repo: RepoRef,
  args: string[],
  env: Record<string, string> = {},
): Promise<{ conflicts: boolean }> {
  if (await busy(repo)) throw new GitError('Finish or abort the merge, rebase or cherry-pick in progress first')
  try {
    await git(repo.path, args, 180_000, { ...NO_EDITOR, ...env })
    return { conflicts: false }
  } catch (e) {
    if (await busy(repo)) return { conflicts: true }
    throw e
  }
}

async function parentsOf(repo: RepoRef, hash: string): Promise<string[]> {
  return (await git(repo.path, ['rev-list', '--parents', '-n', '1', hash])).trim().split(' ').slice(1)
}

export async function cherryPick(repo: RepoRef, ref: string) {
  const hash = await verifyRef(repo, ref)
  const merge = (await parentsOf(repo, hash)).length > 1
  return stoppable(repo, ['cherry-pick', ...(merge ? ['-m', '1'] : []), hash])
}

export async function revertCommit(repo: RepoRef, ref: string) {
  const hash = await verifyRef(repo, ref)
  const merge = (await parentsOf(repo, hash)).length > 1
  return stoppable(repo, ['revert', '--no-edit', ...(merge ? ['-m', '1'] : []), hash])
}

export async function createStash(repo: RepoRef, o: { message: string; untracked: boolean; paths: string[] }) {
  const args = ['--literal-pathspecs', 'stash', 'push']
  if (o.message.trim()) args.push('-m', o.message.trim())
  if (o.untracked) args.push('--include-untracked')
  if (o.paths.length) args.push('--', ...o.paths.map((p) => checkPath(p)))
  const out = await git(repo.path, args)
  if (/No local changes to save/i.test(out)) throw new GitError('There is nothing to stash')
}

const ACTIONS = new Set(['pick', 'reword', 'squash', 'fixup', 'drop'])

// Git runs sequence editor and exec commands through its shell.
const shellArg = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'"

/**
 * Rewrites the commits after `base` (exclusive) up to HEAD, as planned. Every commit of the
 * range must be in the plan, in the new order. Local changes are put aside and restored.
 */
export async function rebase(repo: RepoRef, base: string | null, steps: RebaseStep[]) {
  if (await busy(repo)) throw new GitError('Finish or abort the merge, rebase or cherry-pick in progress first')
  const head = (await git(repo.path, ['rev-parse', 'HEAD'])).trim()
  const baseHash = base ? await verifyRef(repo, base) : null
  const range = baseHash ? `${baseHash}..${head}` : head
  if (await gitOptional(repo.path, ['symbolic-ref', '-q', 'HEAD'], [1]).then((x) => !x?.trim()))
    throw new GitError('HEAD is detached: switch to a branch first')
  const inRange = (await git(repo.path, ['rev-list', '--reverse', range])).split('\n').filter(Boolean)
  if ((await git(repo.path, ['rev-list', '--merges', range])).trim())
    throw new GitError('There is a merge commit in that range: rebase it in a terminal')
  const planned = steps.map((s) => s.hash)
  if (
    planned.length !== inRange.length ||
    new Set(planned).size !== planned.length ||
    planned.some((h) => !inRange.includes(h))
  )
    throw new GitError('The history changed since you opened the plan: open it again')
  for (const s of steps) if (!ACTIONS.has(s.action)) throw new GitError(`Unknown step “${s.action}”`)
  const kept = steps.filter((s) => s.action !== 'drop')
  if (!kept.length) throw new GitError('Keep at least one commit')
  if (kept[0].action === 'squash' || kept[0].action === 'fixup')
    throw new GitError('The first commit cannot be squashed: there is nothing before it to join')

  // Kept in .git while the rebase runs: a reword after a conflict still needs its message.
  const dir = await gitPath(repo, 'git-desk-rebase')
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  let result = { conflicts: false }
  try {
    const lines: string[] = []
    for (const [i, s] of steps.entries()) {
      if (s.action === 'reword') {
        const msg = (s.message ?? '').trim()
        if (!msg) throw new GitError('A reworded commit needs a message')
        const file = join(dir, `msg-${i}`)
        await writeFile(file, msg + '\n')
        lines.push(`pick ${s.hash}`)
        lines.push(`exec git commit --amend --only --allow-empty -q -F ${shellArg(file)}`)
      } else lines.push(`${s.action} ${s.hash}`)
    }
    const todo = join(dir, 'todo')
    await writeFile(todo, lines.join('\n') + '\n')
    result = await stoppable(repo, ['rebase', '-i', '--autostash', ...(baseHash ? [baseHash] : ['--root'])], {
      GIT_SEQUENCE_EDITOR: `cp ${shellArg(todo)}`,
    })
    return result
  } finally {
    if (!result.conflicts) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
