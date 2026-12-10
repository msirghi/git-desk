// The local HTTP server. Listens on 127.0.0.1 only, and every API call needs:
//  - a Host of localhost / 127.0.0.1 (stops DNS-rebinding sites),
//  - the token cookie, set once from the link printed in the terminal,
//  - for writes, the X-Git-Desk header and a JSON body (forces a CORS preflight that we never allow).
import { timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import type { DraftComment, ReviewDraft, SyncOp } from '../shared/types.ts'
import { GhError, checkoutPull, markPullReviewed, pullDetail, pullLists, pullRef, submitReview } from './github.ts'
import { GitError } from './git.ts'
import {
  changesOf,
  commitDetail,
  commitFiles,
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
import { RootError, addRoot, readConfig, removeRoot } from './store.ts'
import { listFolders, pickFolder, suggestFolders } from './folders.ts'
import { PACKAGED, VERSION, install, latestVersion, newer } from './update.ts'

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

async function api(req: IncomingMessage, res: ServerResponse, url: URL, onRestart: () => void) {
  const { pathname } = url
  const method = req.method ?? 'GET'
  if (method !== 'GET' && req.headers['x-git-desk'] !== '1') throw new HttpError(403, 'Missing X-Git-Desk header')

  if (method === 'GET' && pathname === '/api/repos')
    return send(res, 200, await Promise.all(listRepos().map(summarize)))
  if (method === 'GET' && pathname === '/api/config') return send(res, 200, readConfig())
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
  if (method === 'POST' && pathname === '/api/update') {
    await body(req)
    if (!PACKAGED) throw new HttpError(409, 'Running from the source folder: update it with git pull')
    const version = await install()
    send(res, 200, { version })
    setTimeout(onRestart, 200) // let the response reach the browser first
    return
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

  if (method === 'GET' && pathname === '/api/pulls')
    return send(res, 200, await pullLists(url.searchParams.has('refresh')))
  if (method === 'GET' && pathname === '/api/pull') {
    const q = url.searchParams
    return send(res, 200, await pullDetail(pullRef(q.get('host'), q.get('repo'), q.get('n'))))
  }
  const pr = /^\/api\/pull\/(reviewed|checkout|review)$/.exec(pathname)
  if (pr && method === 'POST') {
    const b = await body(req)
    const ref = pullRef(b.host, b.repo, b.n)
    if (pr[1] === 'reviewed') {
      markPullReviewed(ref, str(b.path, 'path'), str(b.key, 'key'), b.value === true)
      return send(res, 200, { ok: true })
    }
    if (pr[1] === 'checkout') return send(res, 200, { repoId: await checkoutPull(ref) })
    await submitReview(ref, reviewDraft(b))
    return send(res, 200, { ok: true })
  }

  const c = /^\/api\/repos\/([0-9a-f]{10})\/commits\/([0-9a-f]{4,40})$/.exec(pathname)
  if (c && method === 'GET') return send(res, 200, await commitDetail(findRepo(c[1]), c[2]))

  const st = /^\/api\/repos\/([0-9a-f]{10})\/stashes\/(\d+)$/.exec(pathname)
  if (st && method === 'GET') return send(res, 200, await stashDiff(findRepo(st[1]), Number(st[2])))

  const m =
    /^\/api\/repos\/([0-9a-f]{10})\/(changes|commits|sync|branch|reviewed|summary|compare|stashes|stash|worktrees|discard|commit)$/.exec(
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
  if (method === 'GET' && action === 'worktrees') return send(res, 200, await worktrees(repo))
  if (method === 'GET' && action === 'commits')
    return send(res, 200, await commitsOf(repo, url.searchParams.get('q') ?? ''))
  if (method !== 'POST') throw new HttpError(405, 'Method not allowed')

  const b = await body(req)
  if (action === 'sync') {
    const op = str(b.op, 'op') as SyncOp
    if (!OPS.includes(op)) throw new HttpError(400, 'Unknown operation')
    await sync(repo, op)
  } else if (action === 'branch') {
    await createBranch(repo, str(b.name, 'name').trim(), str(b.hash, 'hash'))
  } else if (action === 'commit') {
    const paths = Array.isArray(b.paths) ? b.paths.filter((p): p is string => typeof p === 'string') : []
    const hash = await commitFiles(repo, str(b.message, 'message'), paths)
    if (b.push === true) await sync(repo, 'push')
    return send(res, 200, { hash, summary: await summarize(repo) })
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

const LOCKED_PAGE = `<!doctype html><meta charset="utf-8"><title>Git Desk</title>
<body style="font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#555">
<p>Open the link that <b>git-desk</b> printed in the terminal.</p></body>`

export function startServer(opts: { port: number; token: string; staticDir: string | null; onRestart: () => void }) {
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
        return await api(req, res, url, opts.onRestart)
      }
      if (!opts.staticDir) throw new HttpError(404, 'UI is served by Vite in dev')
      if (!authed && (url.pathname === '/' || url.pathname === '/index.html')) {
        res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' })
        return res.end(LOCKED_PAGE)
      }
      return serveStatic(res, opts.staticDir, url.pathname)
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message })
      if (e instanceof GitError || e instanceof RootError || e instanceof GhError)
        return send(res, 422, { error: e.message })
      if (e instanceof Error && req.url?.startsWith('/api/update')) return send(res, 502, { error: e.message })
      console.error(e)
      return send(res, 500, { error: 'Something went wrong' })
    }
  })
  return new Promise<typeof server>((resolve, reject) => {
    server.once('error', reject)
    server.listen(opts.port, '127.0.0.1', () => resolve(server))
  })
}
