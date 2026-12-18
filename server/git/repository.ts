// Identity, references and coordination shared by Git operations.
import { lstat, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { GitError, git, gitOptional } from './git.ts'
import { assertWritable } from './readOnly.ts'

export interface RepoRef {
  id: string
  name: string
  path: string
}

/**
 * For background work (fetch, snapshots): only a repository whose .git is yours. Its
 * .git/config can name programs git runs (a diff driver, a filter, an ssh command); one
 * written by someone else is left alone until you act on it yourself.
 */
export async function ownedByMe(repo: RepoRef): Promise<boolean> {
  if (typeof process.getuid !== 'function') return true // Windows: no owners to compare
  try {
    return (await lstat(join(repo.path, '.git'))).uid === process.getuid()
  } catch {
    return false
  }
}

export async function gitPath(repo: RepoRef, path: string): Promise<string> {
  const relative = (await git(repo.path, ['rev-parse', '--git-path', path])).trim()
  return isAbsolute(relative) ? relative : join(repo.path, relative)
}

export async function verifyRef(repo: RepoRef, ref: string): Promise<string> {
  const name = ref.trim()
  const hash =
    name && !name.startsWith('-') && !/\s/.test(name)
      ? await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', `${name}^{commit}`], [1])
      : null
  if (!hash) throw new GitError(`“${ref}” is not a branch, tag or commit here`)
  return hash.trim()
}

export async function headTree(repo: RepoRef): Promise<string | null> {
  const tree = await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', 'HEAD^{tree}'], [1])
  return tree?.trim() ?? null
}

export async function treeHasFile(repo: RepoRef, tree: string, path: string): Promise<boolean> {
  const entry = await git(repo.path, ['--literal-pathspecs', 'ls-tree', '-z', tree, '--', path])
  return !!entry
}

async function gitDirectories(repo: RepoRef) {
  const [dir, common] = (await git(repo.path, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir']))
    .trimEnd()
    .split('\n')
  return { dir: await realpath(dir), common: await realpath(common) }
}

/** The primary worktree retains its historical refs. Git stores refs/worktree separately in each linked worktree. */
export async function recoveryRefs(repo: RepoRef) {
  const { dir, common } = await gitDirectories(repo)
  const prefix = dir === common ? 'refs/git-desk' : 'refs/worktree/git-desk'
  return {
    checkpoint: `${prefix}/checkpoint`,
    snapshots: `${prefix}/snapshots`,
    history: `${prefix}/snapshot-history/`,
  }
}

const active = new Set<string>()

/** Refuse overlapping mutations of the same repository family, including linked worktrees. */
export async function mutateRepository<T>(repo: RepoRef, run: () => T | Promise<T>): Promise<T> {
  assertWritable('A change to a repository')
  const { common } = await gitDirectories(repo)
  if (active.has(common))
    throw new GitError('Another Git operation is running in this repository. Try again when it finishes.')
  active.add(common)
  try {
    return await run()
  } finally {
    active.delete(common)
  }
}
