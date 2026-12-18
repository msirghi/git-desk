// Filesystem paths are checked here, independently of API routes and Git pathspecs.
import { existsSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, sep, win32 } from 'node:path'
import { GitError } from './git.ts'

export function checkPath(path: string): string {
  if (
    !path ||
    isAbsolute(path) ||
    win32.isAbsolute(path) ||
    path.split(/[\\/]/).some((p) => p === '..' || p.toLowerCase() === '.git') ||
    path.includes('\0')
  )
    throw new GitError('Not a file in this repository')
  return path
}

function within(root: string, path: string): boolean {
  return path === root || path.startsWith(root + sep)
}

/** Check the nearest existing parent too when a file is missing. A symlink at the leaf can be removed safely. */
export function treeEntry(repo: { path: string }, path: string): string {
  const root = realpathSync(repo.path)
  const full = join(root, checkPath(path))
  if (full === root) throw new GitError('Not a file in this repository')
  let parent = dirname(full)
  while (!existsSync(parent) && parent !== root) parent = dirname(parent)
  const realParent = realpathSync(parent)
  if (!within(root, realParent)) throw new GitError('Not a file in this repository')
  if (realParent !== root) checkPath(relative(root, realParent))
  return full
}

/** Resolve an existing file and refuse anything that leads outside the repository. */
export function inTree(repo: { path: string }, path: string): string {
  const full = treeEntry(repo, path)
  if (!existsSync(full)) throw new GitError('The file is not there any more')
  const real = realpathSync(full)
  const root = realpathSync(repo.path)
  if (real === root || !within(root, real)) throw new GitError('Not a file in this repository')
  checkPath(relative(root, real))
  return real
}
