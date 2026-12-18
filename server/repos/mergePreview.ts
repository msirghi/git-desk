// What merging this branch into its base would do, before you open the pull request: how far
// the two have moved apart, the files changed on both sides, and the files that would
// conflict (git merge-tree, a merge in memory: no file or branch is touched).
import type { MergePreview } from '../../shared/types/index.ts'
import { git, gitMaybe, gitRun } from '../git/index.ts'
import { baseBranch } from './summary.ts'
import type { RepoRef } from '../git/index.ts'

const lines = (s: string | null) => (s ?? '').split('\n').filter(Boolean)

/** git merge-tree exits 1 when there are conflicts; its output is still the answer. */
async function mergeTree(cwd: string, a: string, b: string): Promise<{ clean: boolean; files: string[] } | null> {
  const { code, stdout } = await gitRun(cwd, ['merge-tree', '--write-tree', '--name-only', '--no-messages', a, b], {
    timeoutMs: 30_000,
    maxBuffer: 16 * 1024 * 1024,
  })
  if (code !== 0 && code !== 1) return null // git too old, or no common history
  const [, ...files] = lines(stdout)
  return { clean: code === 0, files }
}

export async function mergePreview(repo: RepoRef): Promise<MergePreview> {
  const name = await baseBranch(repo.path)
  const remote = await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}`])
  const base = remote ? `origin/${name}` : name
  const head = (await git(repo.path, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim()
  const fork = (await gitMaybe(repo.path, ['merge-base', 'HEAD', base]))?.trim()
  if (!fork)
    return {
      base,
      branch: head,
      fork: null,
      ahead: 0,
      behind: 0,
      mine: [],
      theirs: [],
      both: [],
      conflicts: null,
      onBase: false,
    }
  const [ahead, behind, mine, uncommitted, theirs, merged] = await Promise.all([
    git(repo.path, ['rev-list', '--count', `${base}..HEAD`]),
    git(repo.path, ['rev-list', '--count', `HEAD..${base}`]),
    git(repo.path, ['diff', '--name-only', fork, 'HEAD']),
    git(repo.path, ['diff', '--name-only', 'HEAD']),
    git(repo.path, ['diff', '--name-only', fork, base]),
    mergeTree(repo.path, 'HEAD', base),
  ])
  const mineSet = new Set([...lines(mine), ...lines(uncommitted)])
  const theirList = lines(theirs)
  return {
    base,
    branch: head,
    onBase: head === name,
    fork,
    ahead: Number(ahead.trim()),
    behind: Number(behind.trim()),
    mine: [...mineSet].sort(),
    theirs: theirList,
    both: theirList.filter((f) => mineSet.has(f)),
    conflicts: merged ? merged.files : null,
  }
}
