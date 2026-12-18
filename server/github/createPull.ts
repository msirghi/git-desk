// Opening a pull request for the branch checked out: pushed first (with the repository's own
// pre-push check), then created on GitHub with `gh pr create`.
import { GhError, gh } from './client.ts'
import { checkName, checkedPush, currentBranch, remoteOf } from '../repos/index.ts'
import type { RepoRef } from '../git/index.ts'

export async function createPull(
  repo: RepoRef,
  opts: { title: string; body: string; base: string; draft: boolean },
): Promise<{ url: string; number: number }> {
  const remote = await remoteOf(repo)
  if (!remote) throw new GhError('This repository has no GitHub remote (origin)')
  if (!opts.title.trim()) throw new GhError('Give the pull request a title')
  await checkName(repo, opts.base)
  const branch = await currentBranch(repo)
  await checkedPush(repo)
  const args = [
    'pr',
    'create',
    '--repo',
    `${remote.host}/${remote.slug}`,
    '--base',
    opts.base,
    '--head',
    branch,
    '--title',
    opts.title.trim(),
    '--body-file',
    '-',
  ]
  if (opts.draft) args.push('--draft')
  const out = await gh(args, { cwd: repo.path, input: opts.body, timeoutMs: 120_000 })
  const url = out.trim().split('\n').pop() ?? ''
  return { url, number: Number(/\/pull\/(\d+)/.exec(url)?.[1] ?? 0) }
}
