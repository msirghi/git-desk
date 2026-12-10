// "Undo anything": the reflog lists every move of HEAD (commit, amend, rebase, reset,
// checkout…); going back to one is a reset that keeps your uncommitted changes.
import type { ReflogEntry } from '../shared/types.ts'
import { GitError, git } from './git.ts'
import type { RepoRef } from './repos.ts'
import { verifyRef } from './repos.ts'
import { busy } from './rewrite.ts'

export async function reflogOf(repo: RepoRef, limit = 80): Promise<ReflogEntry[]> {
  const out = await git(repo.path, [
    'log',
    '-g',
    `-n${limit}`,
    '--date=iso-strict',
    '--format=%H%x1f%gd%x1f%gs',
    'HEAD',
    '--',
  ]).catch(() => '')
  return out
    .split('\n')
    .filter(Boolean)
    .map((line, i) => {
      const [hash, sel, subject] = line.split('\x1f')
      const date = /\{(.+)\}/.exec(sel)?.[1] ?? ''
      const m = /^([^:]+):\s?(.*)$/.exec(subject)
      return { hash, ref: `HEAD@{${i}}`, action: m ? m[1] : subject, message: m ? m[2] : '', date }
    })
}

/** Moves the current branch back to where it was; uncommitted changes stay (or it refuses). */
export async function restoreTo(repo: RepoRef, ref: string): Promise<void> {
  if (await busy(repo)) throw new GitError('Finish or abort the merge, rebase or cherry-pick in progress first')
  const hash = await verifyRef(repo, ref)
  try {
    await git(repo.path, ['reset', '--keep', hash], 60_000)
  } catch (e) {
    throw new GitError(
      `Your uncommitted changes touch files that differ there: commit or stash them first. (${e instanceof Error ? e.message.split('\n')[0] : e})`,
    )
  }
}
