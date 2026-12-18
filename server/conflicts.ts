// A merge, rebase or cherry-pick that stopped on conflicts: which files, their text with
// the conflict markers, writing a resolution, and continuing or aborting.
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ConflictState } from '../shared/types.ts'
import { GitError, git, gitMaybe } from './git.ts'
import { fileText } from './files.ts'
import { inTree, treeEntry } from './repoPaths.ts'
import type { RepoRef } from './repos.ts'

type Op = ConflictState['op']

async function opOf(repo: RepoRef): Promise<Op> {
  const path = async (p: string) => {
    const rel = (await gitMaybe(repo.path, ['rev-parse', '--git-path', p]))?.trim()
    return rel ? existsSync(join(repo.path, rel)) || existsSync(rel) : false
  }
  if ((await path('rebase-merge')) || (await path('rebase-apply'))) return 'rebase'
  if (await path('MERGE_HEAD')) return 'merge'
  if (await path('CHERRY_PICK_HEAD')) return 'cherry-pick'
  if (await path('REVERT_HEAD')) return 'revert'
  return null
}

async function conflicted(repo: RepoRef): Promise<string[]> {
  const out = await git(repo.path, ['diff', '--name-only', '--diff-filter=U', '-z'])
  return [...new Set(out.split('\0').filter(Boolean))]
}

export async function conflictsOf(repo: RepoRef): Promise<ConflictState> {
  const [op, paths] = await Promise.all([opOf(repo), conflicted(repo)])
  const files = await Promise.all(
    paths.map(async (path) => ({ path, text: await fileText(repo, path, null).catch(() => null) })),
  )
  return { op, files }
}

export async function resolveConflict(repo: RepoRef, path: string, text: string): Promise<void> {
  if (!(await conflicted(repo)).includes(path)) throw new GitError('That file has no conflict')
  if (/^(<{7}|>{7})( |$)/m.test(text)) throw new GitError('There are still conflict markers in the file')
  const file = treeEntry(repo, path)
  await writeFile(existsSync(file) ? inTree(repo, path) : file, text, { flag: existsSync(file) ? 'w' : 'wx' })
  await git(repo.path, ['--literal-pathspecs', 'add', '--', path])
}

/** Marks a file resolved as it is on disk (after fixing it in the editor). */
export async function markResolved(repo: RepoRef, path: string): Promise<void> {
  if (!(await conflicted(repo)).includes(path)) throw new GitError('That file has no conflict')
  const text = await fileText(repo, path, null)
  if (/^(<{7}|>{7})( |$)/m.test(text)) throw new GitError('There are still conflict markers in the file')
  await git(repo.path, ['--literal-pathspecs', 'add', '--', path])
}

const NO_EDITOR = { GIT_EDITOR: 'true' }

export async function finishOp(repo: RepoRef, how: 'continue' | 'abort'): Promise<void> {
  const op = await opOf(repo)
  if (!op) throw new GitError('There is no merge or rebase in progress')
  if (how === 'continue' && (await conflicted(repo)).length) throw new GitError('Resolve every conflict first')
  if (how === 'continue' && op === 'merge') {
    await git(repo.path, ['commit', '--no-edit'], 180_000, NO_EDITOR)
    return
  }
  await git(repo.path, [op, `--${how}`], 180_000, NO_EDITOR)
}
