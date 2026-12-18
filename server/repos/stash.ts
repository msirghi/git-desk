// Stashes: the list, what each holds, and applying, popping or dropping one.
import type { FileChange, Stash } from '../../shared/types/index.ts'
import { GitError, git, gitMaybe, parseDiff } from '../git/index.ts'
import type { RepoRef } from '../git/index.ts'

export async function stashes(repo: RepoRef): Promise<Stash[]> {
  const out = await git(repo.path, ['stash', 'list', '--format=%gd%x1f%s%x1f%cI'])
  return out
    .split('\n')
    .filter(Boolean)
    .map((line, index) => {
      const [, message, date] = line.split('\x1f')
      return { index, message, date }
    })
}

const stashRef = (index: number) => {
  if (!Number.isInteger(index) || index < 0) throw new GitError('Bad stash')
  return `stash@{${index}}`
}

export async function stashDiff(repo: RepoRef, index: number): Promise<FileChange[]> {
  const ref = stashRef(index)
  const args = ['stash', 'show', '-p', '--no-color', '--no-ext-diff', '--no-textconv', '-M']
  const out =
    (await gitMaybe(repo.path, [...args, '--include-untracked', ref])) ?? (await git(repo.path, [...args, ref]))
  return parseDiff(out)
}

export async function stashAction(repo: RepoRef, index: number, action: 'apply' | 'pop' | 'drop'): Promise<void> {
  await git(repo.path, ['stash', action, stashRef(index)])
}
