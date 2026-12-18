// Starting an issue (its branch and TASK.md), and what opening and merging a pull request do
// to it.
import type { JiraStarted } from '../../shared/types/index.ts'
import { GitError, git, gitMaybe, gitOptional, verifyRef, type RepoRef, writeLocalFile } from '../git/index.ts'
import { pullLists } from '../github/index.ts'
import { baseBranch, listRepos, repoId } from '../repos/index.ts'
import { addTask } from '../copilot/index.ts'
import { commentOn, jiraIssue, jiraIssues, moveTo } from './issues.ts'
import { jiraLinks, keyIn } from './links.ts'
import { TASK_FILE, checkSite, jiraReady, read } from './settings.ts'

/** A draft update for the issue: the commits on its branches, what they change, its pull requests. */
export async function updateDraft(key: string): Promise<string> {
  const k = key.toUpperCase()
  const links = (await jiraLinks([k]))[k] ?? { branches: [], pulls: [] }
  const parts: string[] = []
  // a task folder shares its branches with the repository it came from: list each once
  const seen = new Set<string>()
  for (const b of links.branches) {
    const repo = (await listRepos()).find((r) => r.id === b.repoId)
    if (!repo) continue
    const common = (await gitMaybe(repo.path, ['rev-parse', '--git-common-dir']))?.trim() ?? repo.path
    const id = `${common.startsWith('/') ? common : `${repo.path}/${common}`}:${b.branch}`
    if (seen.has(id)) continue
    seen.add(id)
    const base = await baseBranch(repo.path).catch(() => 'main')
    const from = (await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', `origin/${base}`]))
      ? `origin/${base}`
      : base
    const log = await gitMaybe(repo.path, ['log', '--no-merges', '--format=%s', `${from}..${b.branch}`])
    const stat = await gitMaybe(repo.path, ['diff', '--shortstat', `${from}...${b.branch}`])
    const commits = (log ?? '').split('\n').filter(Boolean)
    if (!commits.length) continue
    parts.push(
      [`${repo.name}, branch ${b.branch}:`, ...commits.slice(0, 15).map((c) => `- ${c}`)].join('\n'),
      ...(stat?.trim() ? [stat.trim()] : []),
    )
  }
  const pulls = await pullLists().catch(() => null)
  for (const p of links.pulls) {
    const pr = [...(pulls?.mine ?? []), ...(pulls?.reviewed ?? []), ...(pulls?.reviewRequested ?? [])].find(
      (x) => x.repo === p.repo && x.number === p.number,
    )
    parts.push(`Pull request: ${pr?.url ?? `${p.repo}#${p.number}`}`)
  }
  return parts.length ? parts.join('\n\n') : 'No commits on a branch for this issue yet.'
}

function slug(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'work'
  )
}

export function branchFor(key: string, summary: string): string {
  return read().branchFormat.replaceAll('{key}', key).replaceAll('{slug}', slug(summary))
}

/** Where new work starts: origin's copy of the base branch when there is one. */
async function startPoint(repo: RepoRef, base: string): Promise<string> {
  await git(repo.path, ['fetch', 'origin', '--quiet'], 120_000).catch(() => {})
  for (const ref of [`origin/${base}`, base])
    if (await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], [1])) return ref
  return 'HEAD'
}

export async function startIssue(
  repo: RepoRef,
  o: { key: string; base: string; worktree: boolean; taskFile: boolean; branch?: string },
): Promise<JiraStarted> {
  const issue = await jiraIssue(o.key)
  const branch = o.branch?.trim() || branchFor(issue.key, issue.summary)
  if (await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], [1]))
    throw new GitError(`${branch} already exists: switch to it on the Branches tab`)
  const from = await startPoint(repo, o.base)
  let folder: string | undefined
  if (o.worktree) {
    folder = await addTask(repo, branch, await verifyRef(repo, from))
  } else {
    await git(repo.path, ['switch', '--no-track', '-c', branch, from])
  }
  if (o.taskFile) await writeLocalFile(folder ?? repo.path, TASK_FILE, issue.text)
  const jira = await moveTo(issue.key, read().moves.start).catch((e: Error) => e.message)
  return { branch, repoId: folder ? repoId(folder) : repo.id, folder, jira }
}

export async function writeTaskFile(repo: RepoRef, key: string): Promise<string> {
  const issue = await jiraIssue(key)
  return writeLocalFile(repo.path, TASK_FILE, issue.text)
}

/** After a pull request is opened: move the issue and leave the link in it. */
export async function afterPullOpened(branch: string, title: string, url: string): Promise<string> {
  if (!jiraReady()) return ''
  const key = keyIn(`${branch} ${title}`)
  if (!key) return ''
  const notes: string[] = []
  await commentOn(key, 'Pull request: ', url).then(
    () => notes.push(`Linked it in ${key}`),
    (e: Error) => notes.push(e.message),
  )
  notes.push(await moveTo(key, read().moves.pull).catch((e: Error) => e.message))
  return notes.filter(Boolean).join(' · ')
}

export async function afterPullMerged(branch: string, title: string): Promise<string> {
  if (!jiraReady()) return ''
  const key = keyIn(`${branch} ${title}`)
  if (!key) return ''
  return moveTo(key, read().moves.merge).catch((e: Error) => e.message)
}

/** Title and description for a new pull request on an issue's branch. */
export async function pullTextFor(
  branch: string,
  title: string,
  body: string,
): Promise<{ title: string; body: string }> {
  if (!jiraReady()) return { title, body }
  const key = keyIn(branch)
  if (!key) return { title, body }
  const issue = await jiraIssues([key])
    .then((l) => l[0])
    .catch(() => undefined)
  const head = keyIn(title) ? title : issue ? `${key}: ${issue.summary}` : `${key}: ${title}`
  const link = issue?.url ?? `${checkSite(read().site)}/browse/${key}`
  return { title: head, body: body.includes(link) ? body : `${body ? `${body}\n\n` : ''}Jira: ${link}` }
}
