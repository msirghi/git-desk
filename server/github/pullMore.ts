// More of a pull request from here: re-run failed checks, the conversation (comments not on
// a line), the description, draft / ready / close / reopen. And issues assigned to you.
import type { ConversationComment, Issue } from '../../shared/types/index.ts'
import { GhError, gh, withHost, type PullRef } from './client.ts'

const where = (p: PullRef) => `${p.host}/${p.repo}`

/** Re-runs the failed jobs of every Actions run behind these failed checks. */
export async function rerunFailed(p: PullRef, jobIds: number[]): Promise<number> {
  const runs = new Set<number>()
  for (const id of jobIds) {
    if (!Number.isInteger(id) || id < 1) throw new GhError('Unknown check')
    const out = await gh(withHost(p.host, ['api', `repos/${p.repo}/actions/jobs/${id}`]))
    runs.add((JSON.parse(out) as { run_id: number }).run_id)
  }
  for (const run of runs) await gh(['run', 'rerun', String(run), '--failed', '--repo', where(p)], { timeoutMs: 60_000 })
  return runs.size
}

export async function conversation(p: PullRef): Promise<ConversationComment[]> {
  const out = await gh(
    withHost(p.host, ['api', '--paginate', `repos/${p.repo}/issues/${p.number}/comments?per_page=100`]),
  )
  // --paginate glues the pages: "][" between them
  const list = JSON.parse(out.replace(/\]\s*\[/g, ',')) as {
    id: number
    body: string
    created_at: string
    user: { login: string } | null
  }[]
  return list.map((c) => ({ id: c.id, author: c.user?.login ?? 'ghost', body: c.body, createdAt: c.created_at }))
}

export async function addComment(p: PullRef, body: string): Promise<void> {
  if (!body.trim()) throw new GhError('Write a comment first')
  await gh(withHost(p.host, ['api', '-X', 'POST', `repos/${p.repo}/issues/${p.number}/comments`, '--input', '-']), {
    input: JSON.stringify({ body }),
  })
}

export async function editDescription(p: PullRef, title: string, body: string): Promise<void> {
  if (!title.trim()) throw new GhError('The title cannot be empty')
  await gh(withHost(p.host, ['api', '-X', 'PATCH', `repos/${p.repo}/pulls/${p.number}`, '--input', '-']), {
    input: JSON.stringify({ title: title.trim(), body }),
  })
}

const STATES = {
  ready: ['pr', 'ready'],
  draft: ['pr', 'ready', '--undo'],
  close: ['pr', 'close'],
  reopen: ['pr', 'reopen'],
} as const

export async function setPullState(p: PullRef, to: string): Promise<void> {
  const cmd = STATES[to as keyof typeof STATES]
  if (!cmd) throw new GhError('Unknown state')
  const [a, b, ...rest] = cmd
  await gh([a, b, String(p.number), ...rest, '--repo', where(p)], { timeoutMs: 60_000 })
}

export async function myIssues(): Promise<Issue[]> {
  const out = await gh(
    [
      'search',
      'issues',
      '--assignee=@me',
      '--state=open',
      '--limit=100',
      '--json',
      'number,title,url,repository,labels,updatedAt',
    ],
    { timeoutMs: 60_000 },
  )
  const raw = JSON.parse(out) as {
    number: number
    title: string
    url: string
    repository: { nameWithOwner: string }
    labels: { name: string }[]
    updatedAt: string
  }[]
  return raw.map((i) => ({
    host: new URL(i.url).host,
    repo: i.repository.nameWithOwner,
    number: i.number,
    title: i.title,
    url: i.url,
    labels: i.labels.map((l) => l.name),
    updatedAt: i.updatedAt,
  }))
}

const SLUG = /^[\w.-]+\/[\w.-]+$/
const HOST = /^[\w.-]+$/

export async function createIssue(host: string, repo: string, title: string, body: string): Promise<string> {
  if (!HOST.test(host) || !SLUG.test(repo)) throw new GhError('Unknown repository')
  if (!title.trim()) throw new GhError('Write a title')
  const out = await gh(['issue', 'create', '--repo', `${host}/${repo}`, '--title', title.trim(), '--body-file', '-'], {
    input: body,
    timeoutMs: 60_000,
  })
  return out.trim().split('\n').pop() ?? ''
}
