// Pull requests, through the GitHub CLI (`gh`): it is already signed in, so Git Desk
// never sees or stores a GitHub token. Works for github.com and GitHub Enterprise
// (every host `gh auth status` lists).
import { spawn } from 'node:child_process'
import type {
  FileChange,
  PullComment,
  PullDetail,
  PullLists,
  PullRequest,
  ReviewDraft,
  BranchPull,
} from '../shared/types.ts'
import { GitError, fingerprint, parseDiff } from './git.ts'
import { listRepos, remoteOf, type RepoRef } from './repos.ts'
import { checksOf, reviewersOf, reviewsOf, threadsOf, viewerLogin } from './pullActions.ts'
import { isReviewed, pruneReviewed, setReviewed, wasReviewed } from './store.ts'

export class GhError extends Error {}

const SIGN_IN = 'Pull requests need the GitHub CLI: install gh, then run “gh auth login” in a terminal.'

export function gh(
  args: string[],
  opts: {
    input?: string
    cwd?: string
    timeoutMs?: number
    /** resolve with stdout even on failure (GraphQL partial data) */ partial?: boolean
  } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('gh', args, {
      cwd: opts.cwd,
      env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_PAGER: '' },
    })
    let out = ''
    let err = ''
    const timer = setTimeout(() => child.kill(), opts.timeoutMs ?? 30_000)
    child.stdout.on('data', (d: Buffer) => (out += d))
    child.stderr.on('data', (d: Buffer) => (err += d))
    child.on('error', (e: NodeJS.ErrnoException) => {
      clearTimeout(timer)
      reject(new GhError(e.code === 'ENOENT' ? SIGN_IN : e.message))
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0 || (opts.partial && out.trim().startsWith('{'))) return resolve(out)
      if (/auth login|not logged|authentication/i.test(err)) return reject(new GhError(SIGN_IN))
      const message = /"message":\s*"([^"]+)"/.exec(err + out)?.[1] ?? err.trim().split('\n').pop() ?? 'gh failed'
      reject(new GhError(message))
    })
    if (opts.input !== undefined) child.stdin.end(opts.input)
    else child.stdin.end()
  })
}

/** gh for binary output (raw file contents). */
export function ghBytes(args: string[], timeoutMs = 60_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn('gh', args, {
      env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_PAGER: '' },
    })
    const chunks: Buffer[] = []
    let err = ''
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.stdout.on('data', (d: Buffer) => chunks.push(d))
    child.stderr.on('data', (d: Buffer) => (err += d))
    child.on('error', (e) => (clearTimeout(timer), reject(new GhError(e.message))))
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve(Buffer.concat(chunks))
      else reject(new GhError(err.trim().split('\n').pop() || 'gh failed'))
    })
    child.stdin.end()
  })
}

export const withHost = (host: string, args: string[]) => (host === 'github.com' ? args : [...args, '--hostname', host])

async function hosts(): Promise<string[]> {
  const out = await gh(['auth', 'status', '--json', 'hosts'])
  const parsed = JSON.parse(out) as { hosts: Record<string, { state: string }[]> }
  return Object.entries(parsed.hosts)
    .filter(([, accounts]) => accounts.some((a) => a.state === 'success'))
    .map(([host]) => host)
}

// ---- lists -------------------------------------------------------------------------

const FIELDS = `number title url isDraft createdAt updatedAt additions deletions changedFiles
  headRefName baseRefName headRefOid mergeable reviewDecision
  author { login } repository { nameWithOwner }
  comments(last: 1) { totalCount nodes { author { login } createdAt } }
  reviewThreads(first: 100) { nodes { isResolved comments(last: 1) { totalCount nodes { author { login } createdAt } } } }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }`

const QUERY = `query($review: String!, $reviewed: String!, $mine: String!) {
  viewer { login }
  review: search(query: $review, type: ISSUE, first: 50) { nodes { ... on PullRequest { ${FIELDS} } } }
  reviewed: search(query: $reviewed, type: ISSUE, first: 50) { nodes { ... on PullRequest { ${FIELDS} } } }
  mine: search(query: $mine, type: ISSUE, first: 50) { nodes { ... on PullRequest { ${FIELDS} } } }
}`

interface RawPr {
  number: number
  title: string
  url: string
  isDraft: boolean
  createdAt: string
  updatedAt: string
  additions: number
  deletions: number
  changedFiles: number
  headRefName: string
  baseRefName: string
  headRefOid: string
  mergeable: string
  reviewDecision: string | null
  author: { login: string } | null
  repository: { nameWithOwner: string }
  comments: RawComments
  reviewThreads: { nodes: { isResolved: boolean; comments: RawComments }[] }
  commits: { nodes: { commit: { statusCheckRollup: { state: string } | null } }[] }
}

interface RawComments {
  totalCount: number
  nodes: { author: { login: string } | null; createdAt: string }[]
}

/** All the talk on a pull request: how much, and who said the newest thing. */
function talkOf(raw: RawPr) {
  const all = [raw.comments, ...raw.reviewThreads.nodes.map((t) => t.comments)]
  const newest = all.flatMap((c) => c.nodes).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  return {
    talk: all.reduce((n, c) => n + c.totalCount, 0),
    lastBy: newest?.author?.login ?? null,
    unresolved: raw.reviewThreads.nodes.filter((t) => !t.isResolved).length,
  }
}

const CHECKS: Record<string, PullRequest['checks']> = {
  SUCCESS: 'success',
  FAILURE: 'failure',
  ERROR: 'failure',
  PENDING: 'pending',
  EXPECTED: 'pending',
}
const REVIEW: Record<string, PullRequest['review']> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes',
  REVIEW_REQUIRED: 'required',
}

/** Local repositories by "owner/name" (lower case), to link a pull request to its folder. */
function localByRemote(): Map<string, RepoRef> {
  const map = new Map<string, RepoRef>()
  for (const repo of listRepos()) {
    const remote = remoteOf(repo)
    if (remote && !map.has(remote.slug)) map.set(remote.slug, repo)
  }
  return map
}

/** The copy of a GitHub repository in your folders, if there is one. */
export const localCopyOf = (slug: string): RepoRef | undefined => localByRemote().get(slug.toLowerCase())

function toPull(host: string, raw: RawPr, local: Map<string, RepoRef>): PullRequest {
  const rollup = raw.commits.nodes[0]?.commit.statusCheckRollup?.state
  return {
    host,
    repo: raw.repository.nameWithOwner,
    number: raw.number,
    title: raw.title,
    url: raw.url,
    author: raw.author?.login ?? 'ghost',
    draft: raw.isDraft,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    additions: raw.additions,
    deletions: raw.deletions,
    changedFiles: raw.changedFiles,
    headRef: raw.headRefName,
    baseRef: raw.baseRefName,
    headSha: raw.headRefOid,
    checks: rollup ? (CHECKS[rollup] ?? null) : null,
    review: raw.reviewDecision ? (REVIEW[raw.reviewDecision] ?? null) : null,
    conflict: raw.mergeable === 'CONFLICTING',
    comments: raw.comments.totalCount,
    ...talkOf(raw),
    localRepoId: local.get(raw.repository.nameWithOwner.toLowerCase())?.id,
  }
}

let cache: { at: number; data: PullLists } | null = null
const FRESH_MS = 60_000

export async function pullLists(refresh = false): Promise<PullLists> {
  if (!refresh && cache && Date.now() - cache.at < FRESH_MS) return cache.data
  const base = 'is:pr is:open archived:false'
  const vars = [
    '-f',
    `review=${base} review-requested:@me`,
    '-f',
    `reviewed=${base} reviewed-by:@me -author:@me -review-requested:@me`,
    '-f',
    `mine=${base} author:@me`,
  ]
  const local = localByRemote()
  const data: PullLists = { login: '', reviewRequested: [], reviewed: [], mine: [], fetchedAt: '' }
  for (const host of await hosts()) {
    const out = await gh(withHost(host, ['api', 'graphql', '-f', `query=${QUERY}`, ...vars]))
    const d = (JSON.parse(out) as { data: Record<string, { nodes: RawPr[] }> & { viewer: { login: string } } }).data
    data.login ||= d.viewer.login
    const list = (key: string) => d[key].nodes.filter((n) => n.number).map((n) => toPull(host, n, local))
    data.reviewRequested.push(...list('review'))
    data.reviewed.push(...list('reviewed'))
    data.mine.push(...list('mine'))
  }
  const oldestFirst = (a: PullRequest, b: PullRequest) => a.createdAt.localeCompare(b.createdAt)
  data.reviewRequested.sort(oldestFirst)
  data.reviewed.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  data.mine.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  data.fetchedAt = new Date().toISOString()
  cache = { at: Date.now(), data }
  return data
}

// ---- one pull request --------------------------------------------------------------

export interface PullRef {
  host: string
  repo: string
  number: number
}

const SLUG = /^[\w.-]+\/[\w.-]+$/
const HOST = /^[\w.-]+$/

export function pullRef(host: unknown, repo: unknown, number: unknown): PullRef {
  const n = Number(number)
  if (typeof host !== 'string' || !HOST.test(host)) throw new GhError('Bad host')
  if (typeof repo !== 'string' || !SLUG.test(repo)) throw new GhError('Bad repository')
  if (!Number.isInteger(n) || n < 1) throw new GhError('Bad pull request number')
  return { host, repo, number: n }
}

export const scope = (p: PullRef) => `pr:${p.host}/${p.repo.toLowerCase()}#${p.number}`

export interface RawFile {
  filename: string
  previous_filename?: string
  status: string
  additions: number
  deletions: number
  patch?: string
}

/** GitHub gives one patch per file; rebuild a git diff so the normal parser reads it. */
export function filesToDiff(files: RawFile[]): string {
  return files
    .map((f) => {
      const from = f.previous_filename ?? f.filename
      const head = [`diff --git a/${from} b/${f.filename}`]
      if (f.status === 'added') head.push('new file mode 100644')
      if (f.status === 'removed') head.push('deleted file mode 100644')
      if (f.previous_filename) head.push(`rename from ${from}`, `rename to ${f.filename}`)
      if (!f.patch && f.additions + f.deletions === 0 && f.status !== 'renamed')
        head.push(`Binary files a/${from} and b/${f.filename} differ`)
      if (f.patch) head.push(`--- a/${from}`, `+++ b/${f.filename}`, f.patch)
      return head.join('\n')
    })
    .join('\n')
}

interface RawComment {
  id: number
  path: string
  line: number | null
  start_line?: number | null
  side: 'LEFT' | 'RIGHT'
  body: string
  created_at: string
  in_reply_to_id?: number
  user: { login: string } | null
}

async function paginate<T>(p: PullRef, path: string): Promise<T[]> {
  const out = await gh(withHost(p.host, ['api', '--paginate', '--jq', '.[]', path]), { timeoutMs: 60_000 })
  return out
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T)
}

export async function pullDetail(p: PullRef): Promise<PullDetail> {
  const base = `repos/${p.repo}/pulls/${p.number}`
  const [meta, rawFiles, rawComments, threads] = await Promise.all([
    gh(withHost(p.host, ['api', base])),
    paginate<RawFile>(p, `${base}/files?per_page=100`),
    paginate<RawComment>(p, `${base}/comments?per_page=100`),
    threadsOf(p).catch(() => []),
  ])
  const [reviews, me] = await Promise.all([reviewsOf(p).catch(() => []), viewerLogin(p.host).catch(() => '')])
  const m = JSON.parse(meta) as {
    title: string
    body: string | null
    html_url: string
    user: { login: string } | null
    head: { sha: string; ref: string }
    base: { ref: string; sha: string }
    requested_reviewers?: { login: string }[]
    labels?: { name: string; color: string }[]
    state: string
    merged: boolean
    mergeable: boolean | null
    draft?: boolean
  }
  const files: FileChange[] = parseDiff(filesToDiff(rawFiles))
  rawFiles.forEach((raw, i) => {
    const f = files[i]
    if (f && !raw.patch && raw.additions + raw.deletions > 0) {
      f.truncated = true
      f.additions = raw.additions
      f.deletions = raw.deletions
    }
  })
  const s = scope(p)
  for (const f of files) {
    if (!f.key) f.key = fingerprint(f.path)
    f.reviewed = isReviewed(s, f.path, f.key)
    f.changedSinceReview = !f.reviewed && wasReviewed(s, f.path)
  }
  pruneReviewed(s, files)
  const comments: PullComment[] = rawComments
    .filter((c) => c.line !== null)
    .map((c) => ({
      id: c.id,
      path: c.path,
      line: c.line!,
      startLine: c.start_line ?? undefined,
      side: c.side,
      body: c.body,
      author: c.user?.login ?? 'ghost',
      createdAt: c.created_at,
      replyTo: c.in_reply_to_id,
    }))
  const byRoot = new Map(threads.map((t) => [t.rootId, t]))
  for (const c of comments) {
    const t = byRoot.get(c.id)
    if (t) {
      c.threadId = t.id
      c.resolved = t.resolved
    }
  }
  const checks = await checksOf(p, m.head.sha).catch(() => [])
  return {
    title: m.title,
    body: m.body ?? '',
    url: m.html_url,
    author: m.user?.login ?? 'ghost',
    headSha: m.head.sha,
    headRef: m.head.ref,
    baseRef: m.base.ref,
    state: m.merged ? 'merged' : m.state === 'open' ? 'open' : 'closed',
    draft: m.draft === true,
    files,
    comments,
    checks,
    mergeable: m.mergeable,
    baseSha: m.base.sha,
    myReviewSha:
      reviews
        .filter((r) => r.user?.login === me && r.commit_id)
        .toSorted((a, b) => a.submitted_at.localeCompare(b.submitted_at))
        .at(-1)?.commit_id ?? null,
    reviewers: reviewersOf(
      (m.requested_reviewers ?? []).map((u) => u.login),
      reviews,
      m.user?.login ?? '',
    ),
    labels: (m.labels ?? []).map((l) => ({ name: l.name, color: l.color })),
    localRepoId: localByRemote().get(p.repo.toLowerCase())?.id,
  }
}

export async function pullFileBytes(p: PullRef, sha: string, path: string): Promise<Buffer> {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new GhError('Unknown commit')
  if (!path || path.split('/').includes('..')) throw new GhError('Unknown file')
  const enc = path.split('/').map(encodeURIComponent).join('/')
  return ghBytes(
    withHost(p.host, ['api', '-H', 'Accept: application/vnd.github.raw', `repos/${p.repo}/contents/${enc}?ref=${sha}`]),
  )
}

/** A file's text at a commit of the pull request (to show the lines around a change). */
export async function pullFileText(p: PullRef, sha: string, path: string): Promise<string> {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new GhError('Unknown commit')
  if (!path || path.split('/').includes('..')) throw new GhError('Unknown file')
  const enc = path.split('/').map(encodeURIComponent).join('/')
  return gh(
    withHost(p.host, ['api', '-H', 'Accept: application/vnd.github.raw', `repos/${p.repo}/contents/${enc}?ref=${sha}`]),
    { timeoutMs: 60_000 },
  )
}

export function markPullReviewed(p: PullRef, path: string, key: string, value: boolean) {
  setReviewed(scope(p), path, key, value)
}

/** Switches the local copy of the repository to the pull request's branch. */
export async function checkoutPull(p: PullRef): Promise<string> {
  const repo = localByRemote().get(p.repo.toLowerCase())
  if (!repo) throw new GhError(`There is no copy of ${p.repo} in your folders`)
  try {
    await gh(['pr', 'checkout', String(p.number), '--repo', `${p.host}/${p.repo}`], {
      cwd: repo.path,
      timeoutMs: 120_000,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (/would be overwritten|local changes/i.test(msg))
      throw new GitError('You have uncommitted changes that would be overwritten: commit or stash them first')
    throw e
  }
  cache = null
  return repo.id
}

const EVENTS = new Set(['APPROVE', 'REQUEST_CHANGES', 'COMMENT'])

/** Posts one review: the summary, the verdict and every line comment at once. */
export async function submitReview(p: PullRef, draft: ReviewDraft): Promise<void> {
  if (!EVENTS.has(draft.event)) throw new GhError('Unknown review type')
  if (draft.event !== 'APPROVE' && !draft.body.trim() && !draft.comments.length)
    throw new GhError('Write a comment first')
  const payload = {
    commit_id: draft.commitId,
    event: draft.event,
    body: draft.body,
    comments: draft.comments.map((c) => ({ path: c.path, line: c.line, side: c.side, body: c.body })),
  }
  await gh(withHost(p.host, ['api', '-X', 'POST', `repos/${p.repo}/pulls/${p.number}/reviews`, '--input', '-']), {
    input: JSON.stringify(payload),
  })
  cache = null
}

/** The open pull request whose head is this branch, asked of GitHub in the repository's folder. */
export async function branchPull(cwd: string, branch: string): Promise<BranchPull | null> {
  const out = await gh(
    [
      'pr',
      'list',
      '--head',
      branch,
      '--state',
      'open',
      '--limit',
      '1',
      '--json',
      'number,title,url,isDraft,reviewDecision',
    ],
    { cwd, timeoutMs: 15_000 },
  )
  const [p] = JSON.parse(out || '[]') as {
    number: number
    title: string
    url: string
    isDraft: boolean
    reviewDecision: string | null
  }[]
  if (!p) return null
  const m = /^https?:\/\/([^/]+)\/([^/]+\/[^/]+)\/pull\/\d+/.exec(p.url)
  if (!m) return null
  return {
    host: m[1],
    repo: m[2],
    number: p.number,
    title: p.title,
    draft: p.isDraft,
    review:
      p.reviewDecision === 'APPROVED'
        ? 'approved'
        : p.reviewDecision === 'CHANGES_REQUESTED'
          ? 'changes'
          : p.reviewDecision === 'REVIEW_REQUIRED'
            ? 'required'
            : null,
  }
}
