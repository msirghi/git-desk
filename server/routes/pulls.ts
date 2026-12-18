// Pull requests, issues and deployments on GitHub, and opening a pull request from a repository.
import type { DraftComment, ReviewDraft } from '../../shared/types.ts'
import { createPull, pullDefaults } from '../branches.ts'
import { commitPull } from '../commitPull.ts'
import { deployments, deploymentsOf } from '../deployments.ts'
import { imageType } from '../files.ts'
import { gitMaybe } from '../git.ts'
import {
  branchPull,
  checkoutPull,
  gh,
  markPullReviewed,
  pullDetail,
  pullFileBytes,
  pullFileText,
  pullLists,
  pullRef,
  submitReview,
} from '../github.ts'
import { afterPullMerged, afterPullOpened, pullTextFor } from '../jira.ts'
import {
  checkLog,
  commitFiles,
  compareFiles,
  editPull,
  mergePull,
  pullCommits,
  replyTo,
  repoLabels,
  resolveThread,
} from '../pullActions.ts'
import {
  addComment,
  conversation,
  createIssue,
  editDescription,
  myIssues,
  rerunFailed,
  setPullState,
} from '../pullMore.ts'
import {
  HttpError,
  get,
  oneOf,
  post,
  repoGet,
  repoPost,
  sendImage,
  str,
  strs,
  text,
  type Ctx,
  type Route,
} from '../router.ts'
import { pullTestFolder } from '../verify.ts'

type PullRef = ReturnType<typeof pullRef>

/** A GET about one pull request: it is named in the query string. */
const pullGet = (path: string, handler: (ref: PullRef, c: Ctx) => unknown) =>
  get(path, (c) => handler(pullRef(c.q.get('host'), c.q.get('repo'), c.q.get('n')), c))

/** A POST about one pull request: it is named in the body. */
const pullPost = (path: string, handler: (ref: PullRef, c: Ctx) => unknown) =>
  post(path, (c) => handler(pullRef(c.body.host, c.body.repo, c.body.n), c))

const ok = { ok: true }

function reviewDraft(b: Record<string, unknown>): ReviewDraft {
  const event = str(b.event, 'event') as ReviewDraft['event']
  const commitId = str(b.commitId, 'commitId')
  if (!/^[0-9a-f]{40}$/.test(commitId)) throw new HttpError(400, 'Bad commit')
  const comments = Array.isArray(b.comments) ? b.comments : []
  return {
    event,
    commitId,
    body: text(b.body),
    comments: comments.map((c: unknown): DraftComment => {
      const x = (c ?? {}) as Record<string, unknown>
      const line = Number(x.line)
      if (!Number.isInteger(line) || line < 1) throw new HttpError(400, 'Bad line')
      if (x.side !== 'LEFT' && x.side !== 'RIGHT') throw new HttpError(400, 'Bad side')
      return { path: str(x.path, 'path'), line, side: x.side, body: str(x.body, 'comment') }
    }),
  }
}

export const pullRoutes: Route[] = [
  get('/api/pulls', (c) => pullLists(c.q.has('refresh'))),
  pullGet('/api/pull', (ref) => pullDetail(ref)),
  // These two have always taken a missing number as 1.
  get('/api/pull/raw', async (c) => {
    const ref = pullRef(c.q.get('host'), c.q.get('repo'), c.q.get('n') ?? '1')
    const path = c.q.get('path') ?? ''
    if (!imageType(path)) throw new HttpError(400, 'Not an image')
    return sendImage(c.res, path, await pullFileBytes(ref, c.q.get('sha') ?? '', path))
  }),
  get('/api/pull/file', async (c) => {
    const ref = pullRef(c.q.get('host'), c.q.get('repo'), c.q.get('n') ?? '1')
    return { text: await pullFileText(ref, c.q.get('sha') ?? '', c.q.get('path') ?? '') }
  }),
  pullGet('/api/pull/commits', (ref) => pullCommits(ref)),
  pullGet('/api/pull/labels', (ref) => repoLabels(ref)),
  pullGet('/api/pull/commit-files', (ref, c) => commitFiles(ref, c.q.get('sha') ?? '')),
  pullGet('/api/pull/compare', (ref, c) => compareFiles(ref, c.q.get('base') ?? '', c.q.get('head') ?? '')),
  pullGet('/api/pull/conversation', (ref) => conversation(ref)),
  pullGet('/api/pull/log', async (ref, c) => ({ log: await checkLog(ref, Number(c.q.get('job'))) })),

  pullPost('/api/pull/comment', async (ref, c) => {
    await addComment(ref, str(c.body.body, 'body'))
    return ok
  }),
  pullPost('/api/pull/describe', async (ref, c) => {
    await editDescription(ref, str(c.body.title, 'title'), text(c.body.body))
    return ok
  }),
  pullPost('/api/pull/state', async (ref, c) => {
    await setPullState(ref, str(c.body.to, 'to'))
    return ok
  }),
  pullPost('/api/pull/rerun', async (ref, c) => {
    const ids = Array.isArray(c.body.jobs) ? c.body.jobs.map(Number) : []
    return { runs: await rerunFailed(ref, ids) }
  }),
  pullPost('/api/pull/reply', async (ref, c) => {
    await replyTo(ref, Number(c.body.commentId), str(c.body.body, 'body'))
    return ok
  }),
  pullPost('/api/pull/resolve', async (ref, c) => {
    await resolveThread(ref, str(c.body.threadId, 'threadId'), c.body.resolved === true)
    return ok
  }),
  pullPost('/api/pull/edit', async (ref, c) => {
    const list = (v: unknown) => strs(v).filter(Boolean)
    await editPull(ref, {
      addReviewers: list(c.body.addReviewers),
      removeReviewers: list(c.body.removeReviewers),
      addLabels: list(c.body.addLabels),
      removeLabels: list(c.body.removeLabels),
    })
    return ok
  }),
  pullPost('/api/pull/merge', async (ref, c) => {
    const how = oneOf(c.body.method, 'method', ['merge', 'squash', 'rebase'] as const, 'Unknown merge method')
    await mergePull(ref, how, c.body.deleteBranch === true)
    // Move the Jira issue on: its key is in the branch name or the title.
    const head = await gh([
      'pr',
      'view',
      String(ref.number),
      '--repo',
      `${ref.host}/${ref.repo}`,
      '--json',
      'headRefName,title',
    ])
      .then((o) => JSON.parse(o) as { headRefName: string; title: string })
      .catch(() => null)
    const jira = head ? await afterPullMerged(head.headRefName, head.title).catch((e: Error) => e.message) : ''
    return { ok: true, jira }
  }),
  pullPost('/api/pull/reviewed', (ref, c) => {
    markPullReviewed(ref, str(c.body.path, 'path'), str(c.body.key, 'key'), c.body.value === true)
    return ok
  }),
  pullPost('/api/pull/checkout', async (ref) => ({ repoId: await checkoutPull(ref) })),
  pullPost('/api/pull/test-folder', (ref) => pullTestFolder(ref)),
  pullPost('/api/pull/review', async (ref, c) => {
    await submitReview(ref, reviewDraft(c.body))
    return ok
  }),

  get('/api/issues', () => myIssues()),
  post('/api/issues', async (c) => {
    const b = c.body
    const url = await createIssue(str(b.host, 'host'), str(b.repo, 'repo'), str(b.title, 'title'), text(b.body))
    return { url }
  }),

  get('/api/deployments', (c) => {
    const refresh = c.q.has('refresh')
    const repo = c.q.get('repo')
    return repo ? deploymentsOf(repo, refresh) : deployments(refresh)
  }),

  // From a repository
  repoGet('pull-defaults', async (repo) => {
    const d = await pullDefaults(repo)
    return { ...d, ...(await pullTextFor(d.branch, d.title, d.body).catch(() => ({}))) }
  }),
  repoPost('create-pull', async (repo, c) => {
    const b = c.body
    const pr = await createPull(repo, {
      title: str(b.title, 'title'),
      body: text(b.body),
      base: str(b.base, 'base'),
      draft: b.draft === true,
    })
    const branch = ((await gitMaybe(repo.path, ['symbolic-ref', '--short', 'HEAD'])) ?? '').trim()
    const jira = await afterPullOpened(branch, str(b.title, 'title'), pr.url).catch((e: Error) => e.message)
    return { ...pr, jira }
  }),
  repoGet('commit-pull', (repo, c) => commitPull(repo, c.q.get('hash') ?? '', c.q.get('subject') ?? '')),
  repoGet('branch-pull', async (repo, c) => {
    const branch = c.q.get('branch') ?? ''
    if (!branch) return null
    return branchPull(repo.path, branch).catch(() => null)
  }),
]
