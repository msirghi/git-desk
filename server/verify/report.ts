// After a test: its report posted on the pull request or the Jira ticket, and a pull request's
// test folder.
import { markPosted, testRun } from './testRuns.ts'
import { GitError, git, mutateRepository } from '../git/index.ts'
import { commentText, jiraReady } from '../jira/index.ts'
import { addComment, gh, localCopyOf, pullRef, type PullRef } from '../github/index.ts'
import { addTask } from '../copilot/index.ts'
import { listRepos, remoteOf } from '../repos/index.ts'
import type { RepoRef } from '../git/index.ts'

const VERDICT_MARK: Record<string, string> = { passed: '✅ passed', failed: '❌ failed' }

/** A run's report as a comment: screenshots stay in Reef, so their lines become a note. */
async function commentBody(
  id: string,
): Promise<{ text: string; repo: RepoRef; branch: string; ticket: string | null }> {
  const { run, report } = testRun(id)
  const repo = (await listRepos()).find((r) => r.path === run.repoPath)
  if (!repo) throw new GitError(`${run.repoName} is no longer in your folders`)
  if (!report.trim()) throw new GitError('This run has no report to post')
  const body = report.replace(/!\[([^\]]*)\]\([^)]+\)/g, '_(screenshot in Reef: $1)_')
  const head = `**Test of \`${run.branch}\`**: ${VERDICT_MARK[run.verdict] ?? run.verdict} · ✅ ${run.passed} ❌ ${run.failed} · ${run.url}`
  return {
    text: `${head}\n\n${body}\n\n_Tested by GitHub Copilot from Reef._\n`,
    repo,
    branch: run.branch,
    ticket: run.ticket,
  }
}

/** Posts the report on the branch's open pull request, or on its Jira ticket. */
export async function postRun(id: string, to: 'pull' | 'jira'): Promise<{ link: string }> {
  const c = await commentBody(id)
  if (to === 'jira') {
    if (!c.ticket) throw new GitError('The branch names no ticket')
    if (!jiraReady()) throw new GitError('Connect Jira in Settings first')
    await commentText(c.ticket, c.text)
    markPosted(id, 'jira', c.ticket)
    return { link: c.ticket }
  }
  const remote = await remoteOf(c.repo)
  if (!remote) throw new GitError('This repository has no GitHub remote')
  const list = JSON.parse(
    await gh([
      'pr',
      'list',
      '--repo',
      `${remote.host}/${remote.slug}`,
      '--head',
      c.branch,
      '--state',
      'open',
      '--json',
      'number,url',
      '--limit',
      '1',
    ]),
  ) as { number: number; url: string }[]
  if (!list.length) throw new GitError(`There is no open pull request from ${c.branch}`)
  await addComment(pullRef(remote.host, remote.slug, list[0].number), c.text)
  markPosted(id, 'pull', list[0].url)
  return { link: list[0].url }
}

/**
 * Someone else's pull request in a folder of its own (test/pr-<n>, next to your copy), to test
 * it without touching your work. An existing folder is moved to the pull request's latest
 * commit when it has no changes of its own.
 */
export async function pullTestFolder(p: PullRef): Promise<{ path: string; note: string }> {
  const repo = await localCopyOf(p.repo)
  if (!repo) throw new GitError(`There is no copy of ${p.repo} in your folders`)
  return mutateRepository(repo, async () => {
    await git(repo.path, ['fetch', '--quiet', 'origin', `pull/${p.number}/head`], 120_000)
    const hash = (await git(repo.path, ['rev-parse', 'FETCH_HEAD'])).trim()
    const branch = `test/pr-${p.number}`
    const list = await git(repo.path, ['worktree', 'list', '--porcelain'])
    for (const block of list.split('\n\n')) {
      const path = /^worktree (.+)$/m.exec(block)?.[1]
      if (!path || !block.includes(`branch refs/heads/${branch}`)) continue
      if ((await git(path, ['status', '--porcelain'])).trim())
        return { path, note: `${branch} has changes of its own: it was left as it is` }
      await git(path, ['reset', '--quiet', '--hard', hash])
      return { path, note: `Updated ${branch} to the pull request’s latest commit` }
    }
    return { path: await addTask(repo, branch, hash), note: `Made ${branch} next to ${repo.name}` }
  })
}
