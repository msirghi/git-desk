// The check before a push, the commit message style a repository uses, merged branches
// across every repository, and how long changes have been lying uncommitted.
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { Branch, CleanupRepo, CommitStyle, FinishedWorktree, Worktree } from '../shared/types.ts'
import { listBranches } from './branches.ts'
import { GitError, git, gitMaybe } from './git.ts'
import type { RepoRef } from './repos.ts'
import { listRepos, sync, worktrees } from './repos.ts'
import { jiraIssues, jiraReady, keyIn } from './jira.ts'
import { removeTask } from './tasks.ts'
import { runScript, scriptsOf, waitJob } from './scripts.ts'
import { repoSettings } from './store.ts'

/** Push, after the repository's check script passes (Settings → per repository). */
export async function checkedPush(repo: RepoRef): Promise<void> {
  const check = repoSettings(repo.path).prePush
  if (check) {
    if (!scriptsOf(repo).scripts.some((s) => s.name === check))
      throw new GitError(`The check before push, “${check}”, is not a script here any more`)
    const job = await waitJob(runScript(repo, check).id)
    if (job.status !== 'ok') throw new GitError(`${check} failed, so nothing was pushed. Its output is in Scripts.`)
  }
  await sync(repo, 'push')
}

export const TYPES = ['feat', 'fix', 'docs', 'refactor', 'test', 'chore', 'perf', 'build', 'ci', 'style', 'revert']
export const CONVENTIONAL = /^(\w+)(\([^)]*\))?!?: \S/

/** Uses Conventional Commits when most recent commits do (or commitlint is set up). */
export async function commitStyle(repo: RepoRef): Promise<CommitStyle> {
  const subjects = (await git(repo.path, ['log', '-n40', '--no-merges', '--format=%s']).catch(() => ''))
    .split('\n')
    .filter(Boolean)
  const hits = subjects.filter((s) => CONVENTIONAL.test(s))
  const files = await git(repo.path, ['ls-files', '--', 'commitlint.config.*', '.commitlintrc*']).catch(() => '')
  const conventional = !!files.trim() || (subjects.length >= 5 && hits.length / subjects.length >= 0.6)
  const seen = new Set(hits.map((s) => CONVENTIONAL.exec(s)![1]))
  // Where the ticket goes: "feat(PROJ-1): x" or "feat: PROJ-1 x" — whichever the history does more
  const inScope = subjects.filter((s) => /^\w+\([A-Z][A-Z0-9_]+-\d+\)!?: /.test(s)).length
  const inSubject = subjects.filter((s) => /^\w+(\([^)]*\))?!?: \[?[A-Z][A-Z0-9_]+-\d+/.test(s)).length
  const keyProjects = [
    ...new Set(
      subjects.flatMap((s) =>
        [...s.matchAll(/(?<![A-Za-z0-9])([A-Z][A-Z0-9_]+)-\d+(?![A-Za-z0-9])/g)].map((m) => m[1]),
      ),
    ),
  ]
  return {
    conventional,
    types: [...new Set([...TYPES.filter((t) => seen.has(t)), ...TYPES])].slice(0, 9),
    keyInScope: inScope >= inSubject,
    keyProjects,
  }
}

/** Every repository's merged local branches and finished task folders (worktrees). */
export async function cleanupList(): Promise<CleanupRepo[]> {
  const out: CleanupRepo[] = []
  for (const r of listRepos()) {
    const trees = await worktrees(r).catch(() => [])
    // a task folder is listed with its main repository, not on its own
    if (trees.length && trees[0].path !== r.path) continue
    const branches = await listBranches(r).catch(() => [])
    const inTrees = new Set(trees.slice(1).map((t) => t.branch))
    const merged = branches
      .filter((b) => b.merged && !b.current && !b.base && !b.remote && !inTrees.has(b.name))
      .map((b) => b.name)
    const finished = await finishedWorktrees(trees.slice(1), branches)
    if (merged.length || finished.length) out.push({ repoId: r.id, name: r.name, merged, worktrees: finished })
  }
  return out
}

async function finishedWorktrees(trees: Worktree[], branches: Branch[]): Promise<FinishedWorktree[]> {
  const keys = new Map<string, string>()
  if (jiraReady()) for (const t of trees) if (t.branch && keyIn(t.branch)) keys.set(t.branch, keyIn(t.branch)!)
  const done = new Set<string>()
  if (keys.size)
    for (const i of await jiraIssues([...new Set(keys.values())]).catch(() => []))
      if (i.status.category === 'done') done.add(i.key)
  const out: FinishedWorktree[] = []
  for (const t of trees) {
    if (!t.branch) continue
    const b = branches.find((x) => x.name === t.branch)
    const why = b?.merged && !b.base ? 'merged' : b?.gone ? 'gone' : done.has(keys.get(t.branch) ?? '') ? 'done' : null
    if (!why) continue
    // a task just started has nothing on its branch yet: "merged" only means "empty"
    if (why === 'merged' && !(await committedOn(t.path, t.branch))) continue
    const status = await gitMaybe(t.path, ['status', '--porcelain'])
    out.push({ path: t.path, branch: t.branch, why, dirty: (status ?? '').split('\n').filter(Boolean).length })
  }
  return out
}

/** Whether the branch ever got a commit of its own (it moved after it was created). */
async function committedOn(path: string, branch: string): Promise<boolean> {
  const log = await gitMaybe(path, ['reflog', 'show', '--format=%gs', `refs/heads/${branch}`, '--'])
  return (log ?? '').split('\n').filter(Boolean).length > 1
}

/** Removes finished task folders (only clean ones), then their branches when git allows it. */
export async function removeWorktrees(repo: RepoRef, paths: string[]): Promise<string[]> {
  const finished = (await cleanupList()).find((c) => c.repoId === repo.id)?.worktrees ?? []
  const removed: string[] = []
  for (const p of paths) {
    const t = finished.find((w) => w.path === p)
    if (!t) throw new GitError('That folder is not a finished task folder any more')
    if (t.dirty) throw new GitError(`${p.split('/').pop()} has uncommitted files: commit or discard them first`)
    await removeTask(repo, t.path, false)
    // merged: -d is enough; deleted on the remote or done in Jira: the commits may not be in the base
    await git(repo.path, ['branch', t.why === 'merged' ? '-d' : '-D', t.branch]).catch(() => null)
    removed.push(t.path)
  }
  return removed
}

/** When the oldest of these changed files was last written. */
export async function changedSince(repo: RepoRef, paths: string[]): Promise<string | null> {
  let oldest = Infinity
  for (const p of paths.slice(0, 200)) {
    const s = await stat(join(repo.path, p)).catch(() => null)
    if (s && s.mtimeMs < oldest) oldest = s.mtimeMs
  }
  return Number.isFinite(oldest) ? new Date(oldest).toISOString() : null
}
