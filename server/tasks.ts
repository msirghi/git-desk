// Work in parallel: a task gets its own branch in its own folder (a worktree), next to the
// repository, so two agents never touch the same files. Plus tags and bisect.
import { existsSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { BisectState, Commit, FileChange, Tag } from '../shared/types.ts'
import { snapshot } from './checkpoint.ts'
import { checkPath } from './files.ts'
import { GitError, LOG_FORMAT, git, gitMaybe, parseDiff, parseLog } from './git.ts'
import type { RepoRef } from './repos.ts'
import { verifyRef } from './repos.ts'
import { busy, gitPath } from './rewrite.ts'

const NAME = /^(?!-)(?!.*\.\.)(?!.*\/\/)[\w./-]+(?<![./])$/

export async function addTask(repo: RepoRef, branch: string, from: string): Promise<string> {
  if (!NAME.test(branch)) throw new GitError(`“${branch}” is not a valid branch name`)
  const base = await verifyRef(repo, from || 'HEAD')
  const folder = join(dirname(repo.path), `${repo.name}--${branch.replace(/[^\w.-]+/g, '-')}`)
  if (existsSync(folder)) throw new GitError(`${folder.split('/').pop()} already exists next to the repository`)
  await git(repo.path, ['worktree', 'add', '-b', branch, folder, base], 120_000)
  return folder
}

export async function removeTask(repo: RepoRef, path: string, force: boolean): Promise<void> {
  const list = await git(repo.path, ['worktree', 'list', '--porcelain'])
  const paths = list
    .split('\n')
    .filter((l) => l.startsWith('worktree '))
    .map((l) => l.slice(9))
  if (!paths.slice(1).includes(path)) throw new GitError('Not a worktree of this repository')
  await git(repo.path, ['worktree', 'remove', ...(force ? ['--force'] : []), path], 60_000)
}

/** The files of a folder as they are now (uncommitted and new files too), as a commit outside every branch. */
async function folderCommit(repo: RepoRef, path: string): Promise<string> {
  const tree = await snapshot({ ...repo, path })
  return (
    await git(repo.path, ['commit-tree', tree, '-m', 'Reef: compare folders'], 60_000, {
      GIT_AUTHOR_NAME: 'Reef',
      GIT_AUTHOR_EMAIL: 'git-desk@localhost',
      GIT_COMMITTER_NAME: 'Reef',
      GIT_COMMITTER_EMAIL: 'git-desk@localhost',
    })
  ).trim()
}

/**
 * This folder's work next to another folder's (two agents on the same task, say): both as
 * they are now, uncommitted changes included.
 */
export async function compareFolders(
  repo: RepoRef,
  other: string,
): Promise<{ from: string; to: string; files: FileChange[] }> {
  const list = await git(repo.path, ['worktree', 'list', '--porcelain'])
  const paths = list
    .split('\n')
    .filter((l) => l.startsWith('worktree '))
    .map((l) => l.slice(9))
  if (!paths.includes(other) || other === repo.path) throw new GitError('Not another folder of this repository')
  const [from, to] = await Promise.all([folderCommit(repo, repo.path), folderCommit(repo, other)])
  const out = await git(repo.path, ['diff', '--no-color', '--no-ext-diff', '-M', '-U3', from, to, '--'])
  return { from, to, files: parseDiff(out) }
}

/** Takes one file as it is in the other folder (from compareFolders), into this one. */
export async function takeFile(repo: RepoRef, commit: string, path: string): Promise<void> {
  const hash = await verifyRef(repo, commit)
  checkPath(path)
  if ((await gitMaybe(repo.path, ['cat-file', '-e', `${hash}:${path}`])) === null)
    await rm(join(repo.path, path), { force: true })
  else await git(repo.path, ['--literal-pathspecs', 'restore', `--source=${hash}`, '--worktree', '--', path])
}

// ---- tags --------------------------------------------------------------------------------

export async function tagsOf(repo: RepoRef): Promise<Tag[]> {
  const fmt =
    '%(refname:short)%1f%(objecttype)%1f%(*objectname)%1f%(objectname)%1f%(creatordate:iso-strict)%1f%(subject)'
  const [out, remote] = await Promise.all([
    git(repo.path, ['for-each-ref', '--sort=-creatordate', `--format=${fmt}`, 'refs/tags']),
    gitMaybe(repo.path, ['ls-remote', '--tags', '--refs', 'origin']).catch(() => null),
  ])
  const pushed = new Set(
    (remote ?? '')
      .split('\n')
      .map((l) => l.split('\t')[1]?.replace('refs/tags/', ''))
      .filter(Boolean),
  )
  return out
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [name, type, peeled, obj, date, subject] = l.split('\x1f')
      return {
        name,
        hash: type === 'tag' ? peeled : obj,
        date,
        subject,
        annotated: type === 'tag',
        pushed: pushed.has(name),
      }
    })
}

export async function createTag(repo: RepoRef, name: string, ref: string, message: string): Promise<void> {
  if (!NAME.test(name)) throw new GitError(`“${name}” is not a valid tag name`)
  const hash = await verifyRef(repo, ref || 'HEAD')
  const m = message.trim()
  await git(repo.path, ['tag', ...(m ? ['-a', '-m', m] : []), '--', name, hash])
}

export async function pushTag(repo: RepoRef, name: string): Promise<void> {
  if (!NAME.test(name)) throw new GitError('Unknown tag')
  await git(repo.path, ['push', 'origin', `refs/tags/${name}`], 120_000)
}

export async function deleteTag(repo: RepoRef, name: string, remote: boolean): Promise<void> {
  if (!NAME.test(name)) throw new GitError('Unknown tag')
  if (remote) await git(repo.path, ['push', 'origin', `:refs/tags/${name}`], 120_000)
  else await git(repo.path, ['tag', '-d', '--', name])
}

// ---- bisect ------------------------------------------------------------------------------

async function commitOf(repo: RepoRef, ref: string): Promise<Commit | null> {
  const out = await gitMaybe(repo.path, ['log', '-1', LOG_FORMAT, ref, '--'])
  return out ? (parseLog(out)[0] ?? null) : null
}

export async function bisectState(repo: RepoRef): Promise<BisectState> {
  const logFile = await gitPath(repo, 'BISECT_LOG')
  const active = existsSync(logFile)
  const empty = { active, current: null, good: [], bad: null, steps: 0, found: null, log: '' }
  if (!active) return empty
  const log = (await gitMaybe(repo.path, ['bisect', 'log'])) ?? ''
  const good: string[] = []
  let bad: string | null = null
  for (const l of log.split('\n')) {
    const m = /^# (good|bad|old|new): \[([0-9a-f]+)\]/.exec(l)
    if (!m) continue
    if (m[1] === 'good' || m[1] === 'old') good.push(m[2])
    else bad = m[2]
  }
  const found = /^# first (?:bad|new) commit: \[([0-9a-f]+)\]/m.exec(log)
  const vars =
    bad && good.length
      ? await gitMaybe(repo.path, ['rev-list', '--bisect-vars', bad, ...good.map((g) => `^${g}`)])
      : null
  const steps = Number(/bisect_steps=(\d+)/.exec(vars ?? '')?.[1] ?? 0)
  return {
    active,
    current: found ? null : await commitOf(repo, 'HEAD'),
    good,
    bad,
    steps: found ? 0 : steps,
    found: found ? await commitOf(repo, found[1]) : null,
    log,
  }
}

export async function bisectStart(repo: RepoRef, bad: string, good: string): Promise<BisectState> {
  if (await busy(repo)) throw new GitError('Finish or abort the merge, rebase or cherry-pick in progress first')
  const b = await verifyRef(repo, bad || 'HEAD')
  const g = await verifyRef(repo, good)
  const st = await git(repo.path, ['status', '--porcelain', '--untracked-files=no'])
  if (st.trim()) throw new GitError('Commit or stash your changes first: bisect checks out other commits')
  await git(repo.path, ['bisect', 'start', b, g], 60_000)
  return bisectState(repo)
}

export async function bisectMark(repo: RepoRef, how: 'good' | 'bad' | 'skip'): Promise<BisectState> {
  await git(repo.path, ['bisect', how], 60_000)
  return bisectState(repo)
}

export async function bisectReset(repo: RepoRef): Promise<void> {
  await git(repo.path, ['bisect', 'reset'], 60_000)
}

/** Lets a script decide each step (exit 0 = good). */
export async function bisectRun(repo: RepoRef, runner: string, script: string): Promise<BisectState> {
  await git(repo.path, ['bisect', 'run', runner, 'run', script], 30 * 60_000).catch((e) => {
    // "bisect run failed" still leaves a log to show
    if (!/first bad commit/.test(String(e))) throw e
  })
  return bisectState(repo)
}
