// Branches: the list with how far each is ahead or behind, switching, deleting the
// ones already merged, and what a pull request for the current one starts from.
import type { Branch, PullDefaults } from '../../shared/types/index.ts'
import { GitError, git, gitMaybe, gitOptional } from '../git/index.ts'
import { baseBranch } from './summary.ts'
import { remoteOf } from './scan.ts'
import type { RepoRef } from '../git/index.ts'

const SEP = '\x1f'

/** The name when it is a valid branch name; otherwise a GitError. */
export async function checkName(repo: RepoRef, name: string): Promise<string> {
  if (!name || name.startsWith('-') || /\s/.test(name)) throw new GitError(`“${name}” is not a branch name`)
  await git(repo.path, ['check-ref-format', '--branch', name]).catch(() => {
    throw new GitError(`“${name}” is not a branch name`)
  })
  return name
}

/** origin/<base> when it exists (what pull requests merge into), else the local base. */
async function baseRef(repo: RepoRef): Promise<{ base: string; ref: string }> {
  const base = await baseBranch(repo.path)
  const remote = await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${base}`], [1])
  return { base, ref: remote ? `origin/${base}` : base }
}

export async function listBranches(repo: RepoRef): Promise<Branch[]> {
  const fmt = [
    '%(refname)',
    '%(refname:short)',
    '%(upstream:short)',
    '%(upstream:track)',
    '%(committerdate:iso-strict)',
    '%(subject)',
    '%(HEAD)',
  ].join(SEP)
  const [out, { base, ref }] = await Promise.all([
    git(repo.path, ['for-each-ref', `--format=${fmt}`, 'refs/heads', 'refs/remotes']),
    baseRef(repo),
  ])
  const merged = new Set(
    ((await gitMaybe(repo.path, ['branch', '--format=%(refname:short)', '--merged', ref])) ?? '')
      .split('\n')
      .filter(Boolean),
  )
  const rows = out
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split(SEP))
  const tracked = new Set(
    rows
      .filter((r) => r[0].startsWith('refs/heads/'))
      .map((r) => r[2])
      .filter(Boolean),
  )
  const list: Branch[] = []
  for (const [full, name, upstream, track, date, subject, head] of rows) {
    const remote = full.startsWith('refs/remotes/')
    if (remote && (full.endsWith('/HEAD') || tracked.has(name) || name === 'origin')) continue
    list.push({
      name,
      remote,
      current: head === '*',
      upstream: upstream || null,
      ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0),
      behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0),
      gone: track.includes('gone'),
      date,
      subject,
      merged: !remote && name !== base && merged.has(name),
      base: name === base,
    })
  }
  return list.sort(
    (a, b) =>
      Number(b.current) - Number(a.current) || Number(a.remote) - Number(b.remote) || b.date.localeCompare(a.date),
  )
}

export async function switchBranch(repo: RepoRef, name: string, remote: boolean): Promise<void> {
  await checkName(repo, name)
  if (remote) await git(repo.path, ['switch', '--track', name])
  else await git(repo.path, ['switch', name])
}

export async function deleteBranch(repo: RepoRef, name: string, force: boolean): Promise<void> {
  await checkName(repo, name)
  const current = (await gitOptional(repo.path, ['symbolic-ref', '--quiet', '--short', 'HEAD'], [1]))?.trim()
  if (current === name) throw new GitError('You are on this branch: switch to another one first')
  try {
    await git(repo.path, ['branch', force ? '-D' : '-d', name])
  } catch (e) {
    if (e instanceof GitError && /not fully merged/i.test(e.message))
      throw new GitError(`${name} has commits that are not merged anywhere: delete it anyway to lose them`)
    throw e
  }
}

/** Deletes every local branch already merged into the base (not the base or the current one). */
export async function deleteMerged(repo: RepoRef): Promise<string[]> {
  const gone = (await listBranches(repo))
    .filter((b) => b.merged && !b.current && !b.base && !b.remote)
    .map((b) => b.name)
  for (const name of gone) await git(repo.path, ['branch', '-d', name])
  return gone
}

export async function currentBranch(repo: RepoRef): Promise<string> {
  const name = (await gitOptional(repo.path, ['symbolic-ref', '--quiet', '--short', 'HEAD'], [1]))?.trim()
  if (!name) throw new GitError('HEAD is detached: switch to a branch first')
  return name
}

/** Title and description to start from: the commits on this branch that the base doesn't have. */
export async function pullDefaults(repo: RepoRef): Promise<PullDefaults> {
  const branch = await currentBranch(repo)
  const { base, ref } = await baseRef(repo)
  const subjects = ((await gitMaybe(repo.path, ['log', '--format=%s', '--no-merges', `${ref}..HEAD`])) ?? '')
    .split('\n')
    .filter(Boolean)
  const upstream = await gitMaybe(repo.path, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])
  const unpushed = upstream
    ? Number((await gitMaybe(repo.path, ['rev-list', '--count', '@{u}..HEAD']))?.trim() ?? 0)
    : subjects.length
  const humanized = branch.replace(/^[\w-]+\//, '').replace(/[-_]+/g, ' ')
  return {
    branch,
    base,
    title: subjects.length === 1 ? subjects[0] : humanized.charAt(0).toUpperCase() + humanized.slice(1),
    body:
      subjects.length > 1
        ? subjects
            .toReversed()
            .map((s) => `- ${s}`)
            .join('\n')
        : '',
    commits: subjects.length,
    pushed: !!upstream && unpushed === 0,
    remote: (await remoteOf(repo))?.slug ?? null,
  }
}
