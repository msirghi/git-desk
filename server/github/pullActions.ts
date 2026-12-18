// Doing things on a pull request beyond the review: replying in a thread, resolving it,
// reading why a check failed, and merging.
import type { CheckRun, FileChange, Label, PullCommit, PullThreadInfo, Reviewer } from '../../shared/types/index.ts'
import { parseDiff } from '../git/index.ts'
import { GhError, filesToDiff, gh, withHost, type PullRef, type RawFile } from './client.ts'

const [OWNER, NAME] = [0, 1]

/** Review threads: which comment starts each one, and whether it is resolved. */
export async function threadsOf(p: PullRef): Promise<PullThreadInfo[]> {
  const parts = p.repo.split('/')
  const query = `query($owner: String!, $name: String!, $n: Int!) {
    repository(owner: $owner, name: $name) { pullRequest(number: $n) {
      reviewThreads(first: 100) { nodes { id isResolved comments(first: 1) { nodes { databaseId } } } }
    } } }`
  const out = await gh(
    withHost(p.host, [
      'api',
      'graphql',
      '-f',
      `query=${query}`,
      '-f',
      `owner=${parts[OWNER]}`,
      '-f',
      `name=${parts[NAME]}`,
      '-F',
      `n=${p.number}`,
    ]),
  )
  const data = JSON.parse(out) as {
    data: {
      repository: {
        pullRequest: {
          reviewThreads: { nodes: { id: string; isResolved: boolean; comments: { nodes: { databaseId: number }[] } }[] }
        }
      }
    }
  }
  return data.data.repository.pullRequest.reviewThreads.nodes
    .filter((t) => t.comments.nodes[0])
    .map((t) => ({ id: t.id, resolved: t.isResolved, rootId: t.comments.nodes[0].databaseId }))
}

interface RawCheck {
  id: number
  name: string
  status: string
  conclusion: string | null
  html_url: string
  details_url: string
  app: { slug: string } | null
}

export async function checksOf(p: PullRef, sha: string): Promise<CheckRun[]> {
  const out = await gh(withHost(p.host, ['api', `repos/${p.repo}/commits/${sha}/check-runs?per_page=100`]))
  const runs = (JSON.parse(out) as { check_runs: RawCheck[] }).check_runs
  return runs.map((r) => ({
    id: r.id,
    name: r.name,
    state:
      r.status !== 'completed'
        ? 'pending'
        : r.conclusion === 'success' || r.conclusion === 'neutral' || r.conclusion === 'skipped'
          ? 'success'
          : 'failure',
    conclusion: r.conclusion,
    url: r.html_url || r.details_url,
    hasLog: r.app?.slug === 'github-actions',
  }))
}

export async function replyTo(p: PullRef, commentId: number, body: string): Promise<void> {
  if (!Number.isInteger(commentId)) throw new GhError('Unknown comment')
  if (!body.trim()) throw new GhError('Write a reply first')
  await gh(
    withHost(p.host, [
      'api',
      '-X',
      'POST',
      `repos/${p.repo}/pulls/${p.number}/comments/${commentId}/replies`,
      '--input',
      '-',
    ]),
    { input: JSON.stringify({ body }) },
  )
}

export async function resolveThread(p: PullRef, threadId: string, resolved: boolean): Promise<void> {
  if (!/^[\w=-]+$/.test(threadId)) throw new GhError('Unknown thread')
  const op = resolved ? 'resolveReviewThread' : 'unresolveReviewThread'
  const query = `mutation($id: ID!) { ${op}(input: { threadId: $id }) { thread { isResolved } } }`
  await gh(withHost(p.host, ['api', 'graphql', '-f', `query=${query}`, '-f', `id=${threadId}`]))
}

/** The failed steps' output of a GitHub Actions job (the whole log when no step failed). */
export async function checkLog(p: PullRef, jobId: number): Promise<string> {
  if (!Number.isInteger(jobId) || jobId < 1) throw new GhError('Unknown check')
  const repo = `${p.host}/${p.repo}`
  const view = (flag: string) =>
    gh(['run', 'view', '--job', String(jobId), flag, '--repo', repo], { timeoutMs: 90_000 })
  let out = await view('--log-failed').catch(() => '')
  if (!out.trim()) out = await view('--log')
  // "job<TAB>step<TAB>2024-01-01T00:00:00.0000000Z text" → "step │ text"
  const lines = out.split('\n').map((l) => {
    const m = /^[^\t]*\t([^\t]*)\t\uFEFF?\S+Z ?(.*)$/.exec(l)
    if (!m) return l
    return m[1] === 'UNKNOWN STEP' ? m[2] : `${m[1]} │ ${m[2]}`
  })
  return lines.slice(-600).join('\n')
}

const METHODS = { merge: '--merge', squash: '--squash', rebase: '--rebase' } as const

export async function mergePull(p: PullRef, method: keyof typeof METHODS, deleteBranch: boolean): Promise<void> {
  const flag = METHODS[method]
  if (!flag) throw new GhError('Unknown merge method')
  const args = ['pr', 'merge', String(p.number), '--repo', `${p.host}/${p.repo}`, flag]
  if (deleteBranch) args.push('--delete-branch')
  await gh(args, { timeoutMs: 120_000 })
}

// ---- what changed since your review, one commit at a time --------------------------

const logins = new Map<string, string>()

export async function viewerLogin(host: string): Promise<string> {
  let l = logins.get(host)
  if (!l) {
    l = (await gh(withHost(host, ['api', 'user', '--jq', '.login']))).trim()
    logins.set(host, l)
  }
  return l
}

export interface RawReview {
  user: { login: string } | null
  state: string
  commit_id: string
  submitted_at: string
}

export async function reviewsOf(p: PullRef): Promise<RawReview[]> {
  const out = await gh(
    withHost(p.host, ['api', '--paginate', '--jq', '.[]', `repos/${p.repo}/pulls/${p.number}/reviews?per_page=100`]),
  )
  return out
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as RawReview)
}

/** Who was asked to review and what each reviewer said last. */
export function reviewersOf(requested: string[], reviews: RawReview[], author: string): Reviewer[] {
  const state = new Map<string, Reviewer['state']>()
  for (const r of reviews.toSorted((a, b) => a.submitted_at.localeCompare(b.submitted_at))) {
    const who = r.user?.login
    if (!who || who === author) continue
    if (r.state === 'APPROVED') state.set(who, 'approved')
    else if (r.state === 'CHANGES_REQUESTED') state.set(who, 'changes')
    else if (r.state === 'DISMISSED') state.set(who, 'commented')
    else if (!state.has(who)) state.set(who, 'commented')
  }
  for (const who of requested) state.set(who, 'requested')
  return [...state].map(([login, s]) => ({ login, state: s }))
}

export async function pullCommits(p: PullRef): Promise<PullCommit[]> {
  const out = await gh(
    withHost(p.host, ['api', '--paginate', '--jq', '.[]', `repos/${p.repo}/pulls/${p.number}/commits?per_page=100`]),
  )
  return out
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const c = JSON.parse(l) as { sha: string; commit: { message: string; author: { name: string; date: string } } }
      return { sha: c.sha, message: c.commit.message, author: c.commit.author.name, date: c.commit.author.date }
    })
}

const SHA = /^[0-9a-f]{40}$/

export async function commitFiles(p: PullRef, sha: string): Promise<FileChange[]> {
  if (!SHA.test(sha)) throw new GhError('Unknown commit')
  const out = await gh(withHost(p.host, ['api', `repos/${p.repo}/commits/${sha}`]), { timeoutMs: 60_000 })
  return parseDiff(filesToDiff((JSON.parse(out) as { files: RawFile[] }).files ?? [])).map((f) => ({
    ...f,
    reviewed: false,
  }))
}

export async function compareFiles(p: PullRef, base: string, head: string): Promise<FileChange[]> {
  if (!SHA.test(base) || !SHA.test(head)) throw new GhError('Unknown commit')
  const out = await gh(withHost(p.host, ['api', `repos/${p.repo}/compare/${base}...${head}`]), { timeoutMs: 60_000 })
  return parseDiff(filesToDiff((JSON.parse(out) as { files: RawFile[] }).files ?? [])).map((f) => ({
    ...f,
    reviewed: false,
  }))
}

// ---- reviewers and labels --------------------------------------------------------

const LOGIN = /^[A-Za-z0-9][\w.-]*(\/[\w.-]+)?$/

export async function editPull(
  p: PullRef,
  o: { addReviewers: string[]; removeReviewers: string[]; addLabels: string[]; removeLabels: string[] },
): Promise<void> {
  const args = ['pr', 'edit', String(p.number), '--repo', `${p.host}/${p.repo}`]
  for (const r of o.addReviewers) {
    if (!LOGIN.test(r)) throw new GhError(`“${r}” is not a GitHub login`)
    args.push('--add-reviewer', r)
  }
  for (const r of o.removeReviewers) {
    if (!LOGIN.test(r)) throw new GhError(`“${r}” is not a GitHub login`)
    args.push('--remove-reviewer', r)
  }
  for (const l of o.addLabels) args.push(`--add-label=${l}`)
  for (const l of o.removeLabels) args.push(`--remove-label=${l}`)
  if (args.length === 5) return
  await gh(args, { timeoutMs: 60_000 })
}

export async function repoLabels(p: PullRef): Promise<Label[]> {
  const out = await gh(['label', 'list', '--repo', `${p.host}/${p.repo}`, '--limit', '300', '--json', 'name,color'])
  return JSON.parse(out) as Label[]
}
