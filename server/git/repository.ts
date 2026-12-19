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

/** Where versions before 1.2 kept them, under Reef's old name (git-desk). */
export const LEGACY_REF_PREFIXES = ['refs/git-desk/', 'refs/worktree/git-desk/']
const moved = new Set<string>()

/**
 * Checkpoints and snapshots made before 1.2 move to Reef's own refs, once per worktree, so undo
 * keeps its history. Only where a change is allowed (never in a GET), and never in the way.
 */
async function moveLegacyRefs(repo: RepoRef, dir: string, from: string, to: string) {
  if (moved.has(dir)) return
  try {
    assertWritable('Moving Reef refs')
  } catch {
    return
  }
  moved.add(dir)
  try {
    const out = await git(repo.path, ['for-each-ref', '--format=%(refname) %(objectname)', from])
    const lines = out
      .split('\n')
      .filter(Boolean)
      .flatMap((line) => {
        const [ref, oid] = line.split(' ')
        return [`create ${to}${ref.slice(from.length)} ${oid}`, `delete ${ref} ${oid}`]
      })
    if (lines.length) await git(repo.path, ['update-ref', '--stdin'], 20_000, undefined, lines.join('\n') + '\n')
  } catch {
    // the old refs stay, out of sight (history.ts leaves them out); new ones start fresh
  }
}

/** The primary worktree retains its historical refs. Git stores refs/worktree separately in each linked worktree. */
export async function recoveryRefs(repo: RepoRef) {
  const { dir, common } = await gitDirectories(repo)
  const prefix = dir === common ? 'refs/reef' : 'refs/worktree/reef'
  await moveLegacyRefs(repo, dir, dir === common ? LEGACY_REF_PREFIXES[0] : LEGACY_REF_PREFIXES[1], `${prefix}/`)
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
