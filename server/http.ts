// The local HTTP server. Listens on 127.0.0.1 only, and every API call needs:
//  - a Host of localhost / 127.0.0.1 (stops DNS-rebinding sites),
//  - the token cookie, set once from the link printed in the terminal,
//  - for writes, the X-Git-Desk header and a JSON body (forces a CORS preflight that we never allow).
import {
  JiraError,
  afterPullMerged,
  afterPullOpened,
  branchFor,
  jiraIssue,
  jiraIssues,
  jiraLinks,
  jiraMe,
  jiraSettings,
  myJiraIssues,
  pullTextFor,
  saveJiraSettings,
  startIssue,
  commentText,
  createIssue as createJiraIssue,
  transitionIssue,
  updateDraft,
  writeTaskFile,
} from './jira.ts'
import { addTodo, clearDone, codeTodos, moveTodo, removeTodo, todos, updateTodo } from './todos.ts'
import { reflogOf, restoreTo } from './undo.ts'
import {
  restoreFromSnapshot,
  scheduleSnapshots,
  snapshotDiff,
  snapshotStep,
  snapshotsOf,
  takeSnapshot,
  undoStep,
} from './snapshots.ts'
import { discardHunk, saveFile } from './hunks.ts'
import {
  addTask,
  bisectMark,
  bisectReset,
  bisectRun,
  bisectStart,
  bisectState,
  compareFolders,
  createTag,
  deleteTag,
  pushTag,
  removeTask,
  tagsOf,
  takeFile,
} from './tasks.ts'
import { checkedPush, cleanupList, commitStyle, removeWorktrees } from './housekeeping.ts'
import {
  addComment,
  conversation,
  createIssue,
  editDescription,
  myIssues,
  rerunFailed,
  setPullState,
} from './pullMore.ts'
import { deployments, deploymentsOf } from './deployments.ts'
import { timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import type { DraftComment, EditorId, RebaseStep, ReviewDraft, SyncOp } from '../shared/types.ts'
import {
  GhError,
  checkoutPull,
  markPullReviewed,
  pullDetail,
  pullFileText,
  pullLists,
  pullRef,
  submitReview,
  pullFileBytes,
  gh,
  branchPull,
} from './github.ts'
import { blame, fileText, history, imageBytes, imageType, openInEditor } from './files.ts'
import { subscribe } from './watch.ts'
import { agentJobs, jobOutput, jobsOf, runScript, scriptsOf, stopJob } from './scripts.ts'
import { ticketLookup } from './ticket.ts'
import { impactOf, runTests } from './impact.ts'
import { copilotInfo, openCopilotTerminal, runCopilot } from './copilot.ts'
import { branchTest, openTestBrowser, postRun, pullTestFolder, runBranchTest } from './verify.ts'
import { runFile, runsOf, testRun } from './testRuns.ts'
import type { CopilotMode } from '../shared/types.ts'
import { writeLocalFile, writeNotesFile } from './notesFile.ts'
import { markdownFiles } from './markdown.ts'
import { mergePreview } from './mergePreview.ts'
import { codeSearch } from './codeSearch.ts'
import { allFiles, grepRepo } from './tree.ts'
import { commitPull } from './commitPull.ts'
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
} from './pullActions.ts'
import { clearCheckpoint, getCheckpoint, setCheckpoint, sinceCheckpoint } from './checkpoint.ts'
import { commitChanges, lastCommit, undoLastCommit } from './commit.ts'
import { conflictsOf, finishOp, markResolved, resolveConflict } from './conflicts.ts'
import { createPull, deleteBranch, deleteMerged, listBranches, pullDefaults, switchBranch } from './branches.ts'
import { GitError, gitMaybe } from './git.ts'
import {
  changesOf,
  commitDetail,
  compare,
  discardFile,
  stashAction,
  stashDiff,
  stashes,
  worktrees,
  commitsOf,
  countRepos,
  createBranch,
  findRepo,
  listRepos,
  markReviewed,
  searchAll,
  summarize,
  sync,
} from './repos.ts'
import {
  RootError,
  addRoot,
  readConfig,
  removeRoot,
  repoSettings,
  setFetchEvery,
  setRepoSettings,
  setSnapshotEvery,
} from './store.ts'
import { scheduleFetch } from './fetcher.ts'
import { autostartOn, autostartSupported, setAutostart } from './autostart.ts'
import { applySuggestion } from './suggestion.ts'
import { cherryPick, createStash, rebase, revertCommit } from './rewrite.ts'
import { listFolders, pickFolder, suggestFolders } from './folders.ts'
import { PACKAGED, VERSION, install, latestVersion, newer, releaseNotes } from './update.ts'
import {
  attachTerminal,
  closeTerminal,
  listTerminals,
  openTerminal,
  redeemTicket,
  terminalTicket,
  terminalsSupported,
} from './terminal.ts'
import { acceptWebSocket } from './ws.ts'

// Cookies on localhost are shared by every port: name it per port so two copies
// (say, a test one and the real one) never sign each other out.
const cookieName = (port: number) => `git_desk_${port}`
/** Name used up to 0.3.x; still accepted (with the same token) so an update keeps you signed in. */
const LEGACY_COOKIE = 'git_desk'
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

function cookie(req: IncomingMessage, name: string): string {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return ''
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'JSON expected')
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 100_000) throw new HttpError(413, 'Body too large')
  }
  const parsed: unknown = JSON.parse(raw || '{}')
  if (!parsed || typeof parsed !== 'object') throw new HttpError(400, 'Bad body')
  return parsed as Record<string, unknown>
}

const str = (v: unknown, field: string): string => {
  if (typeof v !== 'string' || !v) throw new HttpError(400, `${field} is required`)
  return v
}

const OPS: SyncOp[] = ['fetch', 'pull', 'push']

function reviewDraft(b: Record<string, unknown>): ReviewDraft {
  const event = str(b.event, 'event') as ReviewDraft['event']
  const commitId = str(b.commitId, 'commitId')
  if (!/^[0-9a-f]{40}$/.test(commitId)) throw new HttpError(400, 'Bad commit')
  const comments = Array.isArray(b.comments) ? b.comments : []
  return {
    event,
    commitId,
    body: typeof b.body === 'string' ? b.body : '',
    comments: comments.map((c: unknown): DraftComment => {
      const x = (c ?? {}) as Record<string, unknown>
      const line = Number(x.line)
      if (!Number.isInteger(line) || line < 1) throw new HttpError(400, 'Bad line')
      if (x.side !== 'LEFT' && x.side !== 'RIGHT') throw new HttpError(400, 'Bad side')
      return { path: str(x.path, 'path'), line, side: x.side, body: str(x.body, 'comment') }
    }),
  }
}

async function api(req: IncomingMessage, res: ServerResponse, url: URL, onRestart: () => void, port: number) {
  const { pathname } = url
  const method = req.method ?? 'GET'
  if (method !== 'GET' && req.headers['x-git-desk'] !== '1') throw new HttpError(403, 'Missing X-Git-Desk header')

  if (method === 'GET' && pathname === '/api/repos')
    return send(res, 200, await Promise.all(listRepos().map(summarize)))
  if (method === 'GET' && pathname === '/api/config') return send(res, 200, readConfig())
  if (method === 'GET' && pathname === '/api/code-search')
    return send(res, 200, await codeSearch(url.searchParams.get('q') ?? ''))
  if (method === 'GET' && pathname === '/api/search')
    return send(res, 200, await searchAll(url.searchParams.get('q') ?? ''))
  if (method === 'GET' && pathname === '/api/version') {
    const latest = await latestVersion(url.searchParams.has('check'))
    return send(res, 200, {
      current: VERSION,
      latest,
      updateAvailable: !!latest && newer(latest, VERSION),
      canUpdate: PACKAGED,
    })
  }
  if (method === 'GET' && pathname === '/api/releases')
    return send(res, 200, await releaseNotes(url.searchParams.has('refresh')))
  if (method === 'POST' && pathname === '/api/update') {
    await body(req)
    if (!PACKAGED) throw new HttpError(409, 'Running from the source folder: update it with git pull')
    const version = await install()
    send(res, 200, { version })
    setTimeout(onRestart, 200) // let the response reach the browser first
    return
  }
  if (method === 'GET' && pathname === '/api/terminals')
    return send(res, 200, {
      supported: terminalsSupported(),
      terminals: listTerminals(url.searchParams.get('repo') ?? undefined),
    })
  if (method === 'POST' && pathname === '/api/terminals') {
    const b = await body(req)
    if (b.op === 'open') return send(res, 200, openTerminal(findRepo(str(b.repoId, 'repoId')), b.cols, b.rows, b.run))
    if (b.op === 'ticket') return send(res, 200, { ticket: terminalTicket(str(b.id, 'id')) })
    if (b.op === 'close') {
      closeTerminal(str(b.id, 'id'))
      return send(res, 200, { ok: true })
    }
    throw new HttpError(400, 'Unknown operation')
  }
  if (method === 'GET' && pathname === '/api/autostart')
    return send(res, 200, { supported: autostartSupported, on: autostartOn() })
  if (method === 'POST' && pathname === '/api/autostart') {
    const b = await body(req)
    return send(res, 200, { supported: true, on: setAutostart(b.on === true, port) })
  }
  if (method === 'POST' && pathname === '/api/config/snapshots') {
    const b = await body(req)
    const c = setSnapshotEvery(Number(b.minutes))
    scheduleSnapshots()
    return send(res, 200, c)
  }
  if (method === 'GET' && pathname === '/api/issues') return send(res, 200, await myIssues())
  if (method === 'GET' && pathname === '/api/deployments') {
    const refresh = url.searchParams.has('refresh')
    const repo = url.searchParams.get('repo')
    return send(res, 200, repo ? await deploymentsOf(repo, refresh) : await deployments(refresh))
  }
  if (method === 'POST' && pathname === '/api/issues') {
    const b = await body(req)
    const url = await createIssue(
      str(b.host, 'host'),
      str(b.repo, 'repo'),
      str(b.title, 'title'),
      typeof b.body === 'string' ? b.body : '',
    )
    return send(res, 200, { url })
  }
  if (method === 'GET' && pathname === '/api/cleanup') return send(res, 200, await cleanupList())
  if (method === 'POST' && pathname === '/api/cleanup') {
    const b = await body(req)
    const ids = Array.isArray(b.repoIds) ? b.repoIds.filter((x): x is string => typeof x === 'string') : []
    const deleted: Record<string, string[]> = {}
    for (const id of ids) deleted[id] = await deleteMerged(findRepo(id))
    const trees = b.worktrees && typeof b.worktrees === 'object' ? (b.worktrees as Record<string, unknown>) : {}
    const removed: Record<string, string[]> = {}
    for (const [id, paths] of Object.entries(trees))
      if (Array.isArray(paths))
        removed[id] = await removeWorktrees(
          findRepo(id),
          paths.filter((x): x is string => typeof x === 'string'),
        )
    return send(res, 200, { deleted, removed })
  }
  if (method === 'POST' && pathname === '/api/config/fetch') {
    const b = await body(req)
    const c = setFetchEvery(Number(b.minutes))
    scheduleFetch()
    return send(res, 200, c)
  }
  if (method === 'POST' && pathname === '/api/config/roots') {
    const b = await body(req)
    const path = str(b.path, 'path')
    if (b.remove) return send(res, 200, removeRoot(path))
    const config = addRoot(path)
    return send(res, 200, { ...config, found: countRepos(config.added) })
  }
  if (method === 'GET' && pathname === '/api/folders') return send(res, 200, listFolders())
  if (method === 'GET' && pathname === '/api/folders/suggestions') return send(res, 200, suggestFolders())
  if (method === 'POST' && pathname === '/api/folders/pick') {
    await body(req)
    return send(res, 200, { path: await pickFolder() })
  }

  if (pathname.startsWith('/api/jira/')) return jiraApi(req, res, url, method)
  if (pathname === '/api/todos' || pathname === '/api/code-todos') return todoApi(req, res, pathname, method)
  if (method === 'GET' && pathname === '/api/pulls')
    return send(res, 200, await pullLists(url.searchParams.has('refresh')))
  if (method === 'GET' && pathname === '/api/pull') {
    const q = url.searchParams
    return send(res, 200, await pullDetail(pullRef(q.get('host'), q.get('repo'), q.get('n'))))
  }
  if (method === 'GET' && pathname === '/api/pull/raw') {
    const q = url.searchParams
    const ref = pullRef(q.get('host'), q.get('repo'), q.get('n') ?? '1')
    const path = q.get('path') ?? ''
    if (!imageType(path)) throw new HttpError(400, 'Not an image')
    return sendImage(res, path, await pullFileBytes(ref, q.get('sha') ?? '', path))
  }
  if (method === 'GET' && pathname === '/api/pull/file') {
    const q = url.searchParams
    const ref = pullRef(q.get('host'), q.get('repo'), q.get('n') ?? '1')
    return send(res, 200, { text: await pullFileText(ref, q.get('sha') ?? '', q.get('path') ?? '') })
  }
  const pg = /^\/api\/pull\/(commits|commit-files|compare|labels)$/.exec(pathname)
  if (pg && method === 'GET') {
    const q = url.searchParams
    const ref = pullRef(q.get('host'), q.get('repo'), q.get('n'))
    if (pg[1] === 'commits') return send(res, 200, await pullCommits(ref))
    if (pg[1] === 'labels') return send(res, 200, await repoLabels(ref))
    if (pg[1] === 'commit-files') return send(res, 200, await commitFiles(ref, q.get('sha') ?? ''))
    return send(res, 200, await compareFiles(ref, q.get('base') ?? '', q.get('head') ?? ''))
  }
  if (method === 'GET' && pathname === '/api/pull/conversation') {
    const q = url.searchParams
    return send(res, 200, await conversation(pullRef(q.get('host'), q.get('repo'), q.get('n'))))
  }
  const pm = /^\/api\/pull\/(comment|describe|state|rerun)$/.exec(pathname)
  if (pm && method === 'POST') {
    const b = await body(req)
    const ref = pullRef(b.host, b.repo, b.n)
    if (pm[1] === 'comment') await addComment(ref, str(b.body, 'body'))
    else if (pm[1] === 'describe')
      await editDescription(ref, str(b.title, 'title'), typeof b.body === 'string' ? b.body : '')
    else if (pm[1] === 'state') await setPullState(ref, str(b.to, 'to'))
    else {
      const ids = Array.isArray(b.jobs) ? b.jobs.map(Number) : []
      return send(res, 200, { runs: await rerunFailed(ref, ids) })
    }
    return send(res, 200, { ok: true })
  }
  if (method === 'GET' && pathname === '/api/pull/log') {
    const q = url.searchParams
    const ref = pullRef(q.get('host'), q.get('repo'), q.get('n'))
    return send(res, 200, { log: await checkLog(ref, Number(q.get('job'))) })
  }
  const pr = /^\/api\/pull\/(reviewed|checkout|test-folder|review|reply|resolve|merge|edit)$/.exec(pathname)
  if (pr && method === 'POST') {
    const b = await body(req)
    const ref = pullRef(b.host, b.repo, b.n)
    if (pr[1] === 'reply') {
      await replyTo(ref, Number(b.commentId), str(b.body, 'body'))
      return send(res, 200, { ok: true })
    }
    if (pr[1] === 'resolve') {
      await resolveThread(ref, str(b.threadId, 'threadId'), b.resolved === true)
      return send(res, 200, { ok: true })
    }
    if (pr[1] === 'edit') {
      const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : [])
      await editPull(ref, {
        addReviewers: list(b.addReviewers),
        removeReviewers: list(b.removeReviewers),
        addLabels: list(b.addLabels),
        removeLabels: list(b.removeLabels),
      })
      return send(res, 200, { ok: true })
    }
    if (pr[1] === 'merge') {
      const m = str(b.method, 'method')
      if (m !== 'merge' && m !== 'squash' && m !== 'rebase') throw new HttpError(400, 'Unknown merge method')
      await mergePull(ref, m, b.deleteBranch === true)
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
      return send(res, 200, { ok: true, jira })
    }
    if (pr[1] === 'reviewed') {
      markPullReviewed(ref, str(b.path, 'path'), str(b.key, 'key'), b.value === true)
      return send(res, 200, { ok: true })
    }
    if (pr[1] === 'checkout') return send(res, 200, { repoId: await checkoutPull(ref) })
    if (pr[1] === 'test-folder') return send(res, 200, await pullTestFolder(ref))
    await submitReview(ref, reviewDraft(b))
    return send(res, 200, { ok: true })
  }

  const c = /^\/api\/repos\/([0-9a-f]{10})\/commits\/([0-9a-f]{4,40})$/.exec(pathname)
  if (c && method === 'GET') return send(res, 200, await commitDetail(findRepo(c[1]), c[2]))

  const tr = /^\/api\/test-runs\/([0-9a-f]{12})(?:\/(files|post)(?:\/([\w.-]+))?)?$/.exec(pathname)
  if (tr) {
    if (method === 'GET' && !tr[2]) return send(res, 200, testRun(tr[1]))
    if (method === 'GET' && tr[2] === 'files' && tr[3]) return sendImage(res, tr[3], runFile(tr[1], tr[3]))
    if (method === 'POST' && tr[2] === 'post') {
      const b = await body(req)
      return send(res, 200, await postRun(tr[1], b.to === 'jira' ? 'jira' : 'pull'))
    }
  }

  if (pathname === '/api/agents' && method === 'GET') return send(res, 200, agentJobs())
  if (pathname === '/api/ticket' && method === 'GET')
    return send(res, 200, await ticketLookup(url.searchParams.get('key') ?? ''))

  const jb = /^\/api\/jobs\/([0-9a-f]{12})(\/stop)?$/.exec(pathname)
  if (jb) {
    if (method === 'GET') return send(res, 200, jobOutput(jb[1], Number(url.searchParams.get('from') ?? 0)))
    await body(req)
    stopJob(jb[1])
    return send(res, 200, { ok: true })
  }
  if (method === 'GET' && pathname === '/api/activity') {
    // Server-sent events: a repository's id whenever its files change (for "the agent went quiet").
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
    res.write(': watching\n\n')
    const stops = listRepos().map((r) => subscribe(r, () => res.write(`data: ${r.id}\n\n`)))
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000)
    req.on('close', () => {
      clearInterval(ping)
      stops.forEach((s) => s())
    })
    return
  }
  const w = /^\/api\/repos\/([0-9a-f]{10})\/watch$/.exec(pathname)
  if (w && method === 'GET') {
    // Server-sent events: "change" whenever files in the repository change.
    const repo = findRepo(w[1])
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
    res.write(': watching\n\n')
    const unsubscribe = subscribe(repo, () => res.write('data: change\n\n'))
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000)
    req.on('close', () => {
      clearInterval(ping)
      unsubscribe()
    })
    return
  }

  const st = /^\/api\/repos\/([0-9a-f]{10})\/stashes\/(\d+)$/.exec(pathname)
  if (st && method === 'GET') return send(res, 200, await stashDiff(findRepo(st[1]), Number(st[2])))

  const m =
    /^\/api\/repos\/([0-9a-f]{10})\/(changes|commits|sync|branch|reviewed|summary|compare|stashes|stash|worktrees|discard|commit|file|blame|history|open|branches|switch|delete-branch|delete-merged|pull-defaults|create-pull|last-commit|undo-commit|conflicts|resolve|merge-op|checkpoint|since-checkpoint|raw|scripts|jobs|run|notes-file|cherry-pick|revert|stash-create|rebase|apply-suggestion|reflog|snapshots|snapshot-diff|tags|bisect|commit-style|settings|restore|snapshot|snapshot-restore|discard-hunk|save-file|task-add|task-remove|tag-create|tag-push|tag-delete|jira-start|task-file|compare-folders|take-file|review-file|snapshot-step|snapshot-undo|markdown|merge-preview|commit-pull|copilot|copilot-run|copilot-terminal|branch-test|test-browser|test-runs|impact|run-tests|tree|grep|branch-pull)$/.exec(
      pathname,
    )
  if (!m) throw new HttpError(404, 'Not found')
  const repo = findRepo(m[1])
  const action = m[2]

  if (method === 'GET' && action === 'summary') return send(res, 200, await summarize(repo))
  if (method === 'GET' && action === 'changes') return send(res, 200, await changesOf(repo))
  if (method === 'GET' && action === 'compare')
    return send(res, 200, await compare(repo, url.searchParams.get('from') ?? '', url.searchParams.get('to') ?? ''))
  if (method === 'GET' && action === 'stashes') return send(res, 200, await stashes(repo))
  const q = url.searchParams
  if (method === 'GET' && action === 'tree') return send(res, 200, await allFiles(repo))
  if (method === 'GET' && action === 'branch-pull') {
    const branch = q.get('branch') ?? ''
    if (!branch) return send(res, 200, null)
    return send(res, 200, await branchPull(repo.path, branch).catch(() => null))
  }
  if (method === 'GET' && action === 'grep')
    return send(
      res,
      200,
      await grepRepo(repo, {
        q: q.get('q') ?? '',
        caseSensitive: q.get('case') === '1',
        word: q.get('word') === '1',
        regex: q.get('regex') === '1',
        path: q.get('path') ?? '',
      }),
    )
  if (method === 'GET' && action === 'file')
    return send(res, 200, { text: await fileText(repo, q.get('path') ?? '', q.get('rev') || null) })
  if (method === 'GET' && action === 'commit-pull')
    return send(res, 200, await commitPull(repo, q.get('hash') ?? '', q.get('subject') ?? ''))
  if (method === 'GET' && action === 'blame')
    return send(res, 200, await blame(repo, q.get('path') ?? '', q.get('rev') || null))
  if (method === 'GET' && action === 'scripts') return send(res, 200, scriptsOf(repo))
  if (method === 'GET' && action === 'jobs') return send(res, 200, jobsOf(repo))
  if (method === 'GET' && action === 'copilot') return send(res, 200, await copilotInfo(repo))
  if (method === 'GET' && action === 'raw') {
    const path = q.get('path') ?? ''
    return sendImage(res, path, await imageBytes(repo, path, q.get('rev') || null))
  }
  if (method === 'GET' && action === 'reflog') return send(res, 200, await reflogOf(repo))
  if (method === 'GET' && action === 'merge-preview') return send(res, 200, await mergePreview(repo))
  if (method === 'GET' && action === 'markdown') return send(res, 200, await markdownFiles(repo))
  if (method === 'GET' && action === 'snapshots') return send(res, 200, await snapshotsOf(repo))
  if (method === 'GET' && action === 'snapshot-diff')
    return send(res, 200, await snapshotDiff(repo, q.get('hash') ?? ''))
  if (method === 'GET' && action === 'snapshot-step')
    return send(res, 200, await snapshotStep(repo, q.get('hash') ?? ''))
  if (method === 'GET' && action === 'tags') return send(res, 200, await tagsOf(repo))
  if (method === 'GET' && action === 'bisect') return send(res, 200, await bisectState(repo))
  if (method === 'GET' && action === 'commit-style') return send(res, 200, await commitStyle(repo))
  if (method === 'GET' && action === 'settings') return send(res, 200, repoSettings(repo.path))
  if (method === 'GET' && action === 'branch-test')
    return send(res, 200, await branchTest(repo, q.get('scope') ?? undefined))
  if (method === 'GET' && action === 'test-runs') return send(res, 200, runsOf(repo.path))
  if (method === 'GET' && action === 'checkpoint') return send(res, 200, { checkpoint: await getCheckpoint(repo) })
  if (method === 'GET' && action === 'since-checkpoint') return send(res, 200, await sinceCheckpoint(repo))
  if (method === 'GET' && action === 'last-commit') return send(res, 200, await lastCommit(repo))
  if (method === 'GET' && action === 'conflicts') return send(res, 200, await conflictsOf(repo))
  if (method === 'GET' && action === 'branches') return send(res, 200, await listBranches(repo))
  if (method === 'GET' && action === 'pull-defaults') {
    const d = await pullDefaults(repo)
    return send(res, 200, { ...d, ...(await pullTextFor(d.branch, d.title, d.body).catch(() => ({}))) })
  }
  if (method === 'GET' && action === 'history') return send(res, 200, await history(repo, q.get('path') ?? ''))
  if (method === 'GET' && action === 'worktrees') return send(res, 200, await worktrees(repo))
  if (method === 'GET' && action === 'commits')
    return send(
      res,
      200,
      await commitsOf(repo, url.searchParams.get('q') ?? '', 300, url.searchParams.get('all') === '1'),
    )
  if (method !== 'POST') throw new HttpError(405, 'Method not allowed')

  const b = await body(req)
  if (action === 'sync') {
    const op = str(b.op, 'op') as SyncOp
    if (!OPS.includes(op)) throw new HttpError(400, 'Unknown operation')
    if (op === 'push') await checkedPush(repo)
    else await sync(repo, op)
  } else if (action === 'branch') {
    await createBranch(repo, str(b.name, 'name').trim(), str(b.hash, 'hash'))
  } else if (action === 'commit') {
    const paths = Array.isArray(b.paths) ? b.paths.filter((p): p is string => typeof p === 'string') : []
    const hunks: Record<string, string[]> = {}
    if (b.hunks && typeof b.hunks === 'object')
      for (const [k, v] of Object.entries(b.hunks as Record<string, unknown>))
        if (Array.isArray(v)) hunks[k] = v.filter((h): h is string => typeof h === 'string')
    const hash = await commitChanges(repo, {
      message: str(b.message, 'message'),
      paths,
      hunks,
      amend: b.amend === true,
    })
    if (b.push === true) await checkedPush(repo)
    return send(res, 200, { hash, summary: await summarize(repo) })
  } else if (action === 'cherry-pick' || action === 'revert') {
    const ref = str(b.hash, 'hash')
    const r = action === 'revert' ? await revertCommit(repo, ref) : await cherryPick(repo, ref)
    return send(res, 200, { ...r, summary: await summarize(repo) })
  } else if (action === 'stash-create') {
    const paths = Array.isArray(b.paths) ? b.paths.filter((p): p is string => typeof p === 'string') : []
    await createStash(repo, {
      message: typeof b.message === 'string' ? b.message : '',
      untracked: b.untracked === true,
      paths,
    })
  } else if (action === 'rebase') {
    const steps = Array.isArray(b.steps)
      ? b.steps.map((s) => {
          const o = (s ?? {}) as Record<string, unknown>
          return {
            hash: str(o.hash, 'hash'),
            action: str(o.action, 'action') as RebaseStep['action'],
            message: typeof o.message === 'string' ? o.message : undefined,
          }
        })
      : []
    const r = await rebase(repo, typeof b.base === 'string' && b.base ? b.base : null, steps)
    return send(res, 200, { ...r, summary: await summarize(repo) })
  } else if (action === 'apply-suggestion') {
    await applySuggestion(repo, {
      path: str(b.path, 'path'),
      startLine: Number(b.startLine),
      line: Number(b.line),
      text: typeof b.text === 'string' ? b.text : '',
      branch: str(b.branch, 'branch'),
    })
  } else if (action === 'run') {
    return send(res, 200, runScript(repo, str(b.script, 'script')))
  } else if (action === 'impact') {
    const paths = Array.isArray(b.paths) ? b.paths.filter((p): p is string => typeof p === 'string') : []
    return send(res, 200, await impactOf(repo, paths))
  } else if (action === 'run-tests') {
    const tests = Array.isArray(b.tests) ? b.tests.filter((p): p is string => typeof p === 'string') : []
    return send(res, 200, runTests(repo, tests))
  } else if (action === 'copilot-run') {
    const mode = (typeof b.mode === 'string' ? b.mode : 'safe') as CopilotMode
    return send(
      res,
      200,
      runCopilot(repo, str(b.prompt, 'prompt'), mode, {
        resume: b.resume === true,
        model: typeof b.model === 'string' ? b.model : '',
      }),
    )
  } else if (action === 'branch-test') {
    return send(
      res,
      200,
      await runBranchTest(repo, {
        prompt: str(b.prompt, 'prompt'),
        url: str(b.url, 'url'),
        browser: b.browser === 'chrome' || b.browser === 'terminal' ? b.browser : 'profile',
        scope: b.scope === 'uncommitted' ? 'uncommitted' : 'branch',
        screens: b.screens === 'mobile' || b.screens === 'both' ? b.screens : 'desktop',
        notes: typeof b.notes === 'string' ? b.notes.slice(0, 4000) : '',
        start: typeof b.start === 'string' ? b.start : '',
        rounds: Number(b.rounds) || 0,
        model: typeof b.model === 'string' ? b.model : '',
      }),
    )
  } else if (action === 'test-browser') {
    await openTestBrowser(str(b.url, 'url'))
  } else if (action === 'copilot-terminal') {
    openCopilotTerminal(repo)
  } else if (action === 'notes-file') {
    return send(res, 200, { file: await writeNotesFile(repo, str(b.text, 'text')) })
  } else if (action === 'review-file') {
    return send(res, 200, { file: await writeLocalFile(repo.path, 'REVIEW.md', str(b.text, 'text')) })
  } else if (action === 'checkpoint') {
    if (b.clear === true) await clearCheckpoint(repo)
    else return send(res, 200, { checkpoint: await setCheckpoint(repo) })
    return send(res, 200, { checkpoint: null })
  } else if (action === 'restore') {
    await restoreTo(repo, str(b.hash, 'hash'))
  } else if (action === 'snapshot') {
    return send(res, 200, { snapshot: await takeSnapshot(repo) })
  } else if (action === 'snapshot-undo') {
    await undoStep(repo, str(b.hash, 'hash'))
  } else if (action === 'snapshot-restore') {
    await restoreFromSnapshot(repo, str(b.hash, 'hash'), str(b.path, 'path'))
  } else if (action === 'discard-hunk') {
    await discardHunk(repo, str(b.path, 'path'), str(b.header, 'header'))
  } else if (action === 'save-file') {
    await saveFile(repo, str(b.path, 'path'), typeof b.text === 'string' ? b.text : '')
  } else if (action === 'task-add') {
    return send(res, 200, {
      path: await addTask(repo, str(b.branch, 'branch').trim(), typeof b.from === 'string' ? b.from : ''),
    })
  } else if (action === 'compare-folders') {
    return send(res, 200, await compareFolders(repo, str(b.path, 'path')))
  } else if (action === 'take-file') {
    await takeFile(repo, str(b.commit, 'commit'), str(b.path, 'path'))
  } else if (action === 'task-remove') {
    await removeTask(repo, str(b.path, 'path'), b.force === true)
  } else if (action === 'tag-create') {
    await createTag(
      repo,
      str(b.name, 'name').trim(),
      typeof b.hash === 'string' ? b.hash : '',
      typeof b.message === 'string' ? b.message : '',
    )
  } else if (action === 'tag-push') {
    await pushTag(repo, str(b.name, 'name'))
  } else if (action === 'tag-delete') {
    await deleteTag(repo, str(b.name, 'name'), b.remote === true)
  } else if (action === 'bisect') {
    const op = str(b.op, 'op')
    if (op === 'start')
      return send(res, 200, await bisectStart(repo, typeof b.bad === 'string' ? b.bad : '', str(b.good, 'good')))
    if (op === 'good' || op === 'bad' || op === 'skip') return send(res, 200, await bisectMark(repo, op))
    if (op === 'run') {
      const { runner } = scriptsOf(repo)
      const script = str(b.script, 'script')
      if (!runner || !scriptsOf(repo).scripts.some((x) => x.name === script))
        throw new HttpError(400, `There is no script “${script}”`)
      return send(res, 200, await bisectRun(repo, runner, script))
    }
    if (op !== 'reset') throw new HttpError(400, 'Unknown bisect step')
    await bisectReset(repo)
  } else if (action === 'settings') {
    return send(
      res,
      200,
      setRepoSettings(repo.path, {
        prePush: typeof b.prePush === 'string' ? b.prePush : undefined,
        checks: Array.isArray(b.checks)
          ? b.checks.filter((x): x is string => typeof x === 'string').slice(0, 10)
          : undefined,
        testEnvs: Array.isArray(b.testEnvs)
          ? b.testEnvs
              .filter(
                (x): x is { name: string; url: string } =>
                  !!x && typeof x === 'object' && typeof x.name === 'string' && typeof x.url === 'string',
              )
              .map((x) => ({ name: x.name.trim().slice(0, 40), url: x.url.trim() }))
              .filter((x) => x.name && /^https?:\/\//.test(x.url))
              .slice(0, 12)
          : undefined,
      }),
    )
  } else if (action === 'undo-commit') {
    await undoLastCommit(repo)
  } else if (action === 'resolve') {
    if (typeof b.text === 'string') await resolveConflict(repo, str(b.path, 'path'), b.text)
    else await markResolved(repo, str(b.path, 'path'))
  } else if (action === 'merge-op') {
    const how = str(b.how, 'how')
    if (how !== 'continue' && how !== 'abort') throw new HttpError(400, 'Unknown operation')
    await finishOp(repo, how)
  } else if (action === 'switch') {
    await switchBranch(repo, str(b.name, 'name'), b.remote === true)
  } else if (action === 'delete-branch') {
    await deleteBranch(repo, str(b.name, 'name'), b.force === true)
  } else if (action === 'delete-merged') {
    const deleted = await deleteMerged(repo)
    return send(res, 200, { deleted, summary: await summarize(repo) })
  } else if (action === 'jira-start') {
    const started = await startIssue(repo, {
      key: str(b.key, 'key'),
      base: typeof b.base === 'string' && b.base ? b.base : (await summarize(repo)).base,
      worktree: b.worktree === true,
      taskFile: b.taskFile === true,
      branch: typeof b.branch === 'string' ? b.branch : undefined,
    })
    return send(res, 200, started)
  } else if (action === 'task-file') {
    return send(res, 200, { file: await writeTaskFile(repo, str(b.key, 'key')) })
  } else if (action === 'create-pull') {
    const pr = await createPull(repo, {
      title: str(b.title, 'title'),
      body: typeof b.body === 'string' ? b.body : '',
      base: str(b.base, 'base'),
      draft: b.draft === true,
    })
    const branch = ((await gitMaybe(repo.path, ['symbolic-ref', '--short', 'HEAD'])) ?? '').trim()
    const jira = await afterPullOpened(branch, str(b.title, 'title'), pr.url).catch((e: Error) => e.message)
    return send(res, 200, { ...pr, jira })
  } else if (action === 'open') {
    await openInEditor(repo, str(b.path, 'path'), Number(b.line), str(b.editor, 'editor') as EditorId)
    return send(res, 200, { ok: true })
  } else if (action === 'discard') {
    await discardFile(repo, str(b.path, 'path'))
  } else if (action === 'stash') {
    const op = str(b.action, 'action')
    if (op !== 'apply' && op !== 'pop' && op !== 'drop') throw new HttpError(400, 'Unknown stash action')
    await stashAction(repo, Number(b.index), op)
  } else if (action === 'reviewed') {
    markReviewed(repo, str(b.path, 'path'), str(b.key, 'key'), b.value === true)
    return send(res, 200, { ok: true })
  }
  return send(res, 200, await summarize(repo))
}

/** An image from a repository: shown in <img> only; the CSP keeps an SVG's scripts from running. */
function sendImage(res: ServerResponse, path: string, bytes: Buffer) {
  res.writeHead(200, {
    'content-type': imageType(path) ?? 'application/octet-stream',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-cache',
  })
  res.end(bytes)
}

function serveStatic(res: ServerResponse, root: string, pathname: string) {
  const safe = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '')
  let file = join(root, safe)
  if (!file.startsWith(root + sep) && file !== root) file = join(root, 'index.html')
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
  const immutable = file.includes(`${sep}assets${sep}`)
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  res.end(readFileSync(file))
}

const LOCKED_PAGE = `<!doctype html><meta charset="utf-8"><title>Reef</title>
<body style="font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#555">
<p>Open the link that <b>git-desk</b> printed in the terminal.</p></body>`

export function startServer(opts: {
  port: number
  token: string
  staticDir: string | null
  onRestart: () => void
  /** Pages that may open a terminal: the exact origin of the UI (Vite's, in dev). */
  origins: string[]
}) {
  scheduleFetch()
  scheduleSnapshots()
  const server = createServer(async (req, res) => {
    try {
      const host = (req.headers.host ?? '').replace(/:\d+$/, '')
      if (!LOCAL_HOSTS.has(host)) throw new HttpError(403, 'Forbidden host')
      const url = new URL(req.url ?? '/', 'http://localhost')

      if (url.pathname === '/auth') {
        if (!same(url.searchParams.get('token') ?? '', opts.token)) throw new HttpError(403, 'Wrong token')
        res.writeHead(302, {
          'set-cookie': `${cookieName(opts.port)}=${opts.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`,
          location: '/',
        })
        return res.end()
      }

      const authed =
        same(cookie(req, cookieName(opts.port)), opts.token) || same(cookie(req, LEGACY_COOKIE), opts.token)
      if (url.pathname.startsWith('/api/')) {
        if (!authed) throw new HttpError(401, 'Not signed in: open the link from the terminal')
        return await api(req, res, url, opts.onRestart, opts.port)
      }
      if (!opts.staticDir) throw new HttpError(404, 'UI is served by Vite in dev')
      if (!authed && (url.pathname === '/' || url.pathname === '/index.html')) {
        res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' })
        return res.end(LOCKED_PAGE)
      }
      return serveStatic(res, opts.staticDir, url.pathname)
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message })
      if (e instanceof GitError || e instanceof RootError || e instanceof GhError || e instanceof JiraError)
        return send(res, 422, { error: e.message })
      if (e instanceof Error && req.url?.startsWith('/api/update')) return send(res, 502, { error: e.message })
      console.error(e)
      return send(res, 500, { error: 'Something went wrong' })
    }
  })
  // Terminals. A WebSocket gets no CORS protection: any site you visit may try to open one
  // to localhost, and it can't carry the X-Git-Desk header. So, besides the Host and the
  // cookie: the Origin must be the app's own (a browser sets it, a page can't), and a
  // one-time ticket from POST /api/terminals (which has every usual check) is required.
  server.on('upgrade', (req, socket, head) => {
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`)
    socket.on('error', () => {})
    const host = (req.headers.host ?? '').replace(/:\d+$/, '')
    if (!LOCAL_HOSTS.has(host)) return refuse('403 Forbidden')
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname !== '/api/terminals/ws') return refuse('404 Not Found')
    if (!opts.origins.includes(req.headers.origin ?? '')) return refuse('403 Forbidden')
    const authed = same(cookie(req, cookieName(opts.port)), opts.token) || same(cookie(req, LEGACY_COOKIE), opts.token)
    if (!authed) return refuse('401 Unauthorized')
    const id = redeemTicket(url.searchParams.get('ticket'))
    if (!id) return refuse('403 Forbidden')
    const conn = acceptWebSocket(req, socket, head)
    if (conn) attachTerminal(id, conn)
  })
  return new Promise<typeof server>((resolve, reject) => {
    server.once('error', reject)
    server.listen(opts.port, '127.0.0.1', () => resolve(server))
  })
}

/** Jira: settings, your issues, one issue, moving it, and where its work is. */
async function jiraApi(req: IncomingMessage, res: ServerResponse, url: URL, method: string) {
  const q = url.searchParams
  const list = (v: string | null) =>
    (v ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
  const p = url.pathname.slice('/api/jira/'.length)
  if (method === 'GET') {
    if (p === 'settings') return send(res, 200, jiraSettings())
    if (p === 'mine') return send(res, 200, await myJiraIssues(q.get('view') === 'open' ? 'open' : 'sprint'))
    if (p === 'issues') return send(res, 200, await jiraIssues(list(q.get('keys'))))
    if (p === 'issue') return send(res, 200, await jiraIssue(q.get('key') ?? ''))
    if (p === 'links') return send(res, 200, await jiraLinks(list(q.get('keys'))))
    if (p === 'update-draft') return send(res, 200, { text: await updateDraft(q.get('key') ?? '') })
    if (p === 'branch-name') return send(res, 200, { branch: branchFor(q.get('key') ?? '', q.get('summary') ?? '') })
    throw new HttpError(404, 'Not found')
  }
  const b = await body(req)
  if (p === 'settings') {
    const moves = b.moves && typeof b.moves === 'object' ? (b.moves as Record<string, unknown>) : null
    const s = (v: unknown) => (typeof v === 'string' ? v : undefined)
    return send(
      res,
      200,
      saveJiraSettings({
        site: s(b.site),
        email: s(b.email),
        token: s(b.token),
        branchFormat: s(b.branchFormat),
        commitKey: typeof b.commitKey === 'boolean' ? b.commitKey : undefined,
        moves: moves ? { start: s(moves.start), pull: s(moves.pull), merge: s(moves.merge) } : undefined,
        clear: b.clear === true,
      }),
    )
  }
  if (p === 'test') return send(res, 200, await jiraMe())
  if (p === 'create') {
    const key = await createJiraIssue({
      project: str(b.project, 'project'),
      summary: str(b.summary, 'summary'),
      description: typeof b.description === 'string' ? b.description : '',
      parent: typeof b.parent === 'string' && b.parent ? b.parent : undefined,
    })
    const todo = typeof b.todoId === 'string' && b.todoId ? updateTodo(b.todoId, { issueKey: key }) : null
    return send(res, 200, { key, todo })
  }
  if (p === 'comment') {
    await commentText(str(b.key, 'key'), str(b.text, 'text'))
    return send(res, 200, { ok: true })
  }
  if (p === 'transition') {
    await transitionIssue(str(b.key, 'key'), str(b.id, 'id'))
    return send(res, 200, await jiraIssue(str(b.key, 'key')))
  }
  throw new HttpError(404, 'Not found')
}

async function todoApi(req: IncomingMessage, res: ServerResponse, pathname: string, method: string) {
  if (pathname === '/api/code-todos') {
    if (method !== 'GET') throw new HttpError(405, 'Method not allowed')
    return send(res, 200, await codeTodos())
  }
  if (method === 'GET') return send(res, 200, todos())
  const b = await body(req)
  const id = () => str(b.id, 'id')
  if (b.op === 'add') {
    const src = b.source && typeof b.source === 'object' ? (b.source as Record<string, unknown>) : null
    const source = src
      ? {
          repoId: str(src.repoId, 'repoId'),
          repoName: str(src.repoName, 'repoName'),
          path: str(src.path, 'path'),
          line: Number(src.line) || 1,
        }
      : undefined
    addTodo(str(b.text, 'text'), source, typeof b.issueKey === 'string' ? b.issueKey : undefined)
  } else if (b.op === 'update')
    updateTodo(id(), {
      text: typeof b.text === 'string' ? b.text : undefined,
      done: typeof b.done === 'boolean' ? b.done : undefined,
    })
  else if (b.op === 'remove') removeTodo(id())
  else if (b.op === 'clear-done') clearDone()
  else if (b.op === 'move') moveTodo(id(), typeof b.before === 'string' ? b.before : null)
  else throw new HttpError(400, 'Unknown operation')
  return send(res, 200, todos())
}
