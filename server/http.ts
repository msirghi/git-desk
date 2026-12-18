// The local HTTP server. Listens on 127.0.0.1 only, and every API call needs:
//  - a Host of localhost / 127.0.0.1 (stops DNS-rebinding sites),
//  - the token cookie, set once from the link printed in the terminal,
//  - for writes, the X-Git-Desk header and a JSON body (forces a CORS preflight that we never allow).
import { timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { scheduleFetch } from './fetcher.ts'
import { GitError } from './git.ts'
import { GhError } from './github.ts'
import { JiraError } from './jira.ts'
import { HttpError, dispatch, send } from './router.ts'
import { ROUTES } from './routes/index.ts'
import { scheduleSnapshots } from './snapshots.ts'
import { RootError } from './store.ts'
import { attachTerminal, redeemTicket } from './terminal.ts'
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

/** An API call, signed in: writes need the X-Git-Desk header; the route table does the rest (routes/). */
function api(req: IncomingMessage, res: ServerResponse, url: URL, onRestart: () => void, port: number) {
  const method = req.method ?? 'GET'
  if (method !== 'GET' && req.headers['x-git-desk'] !== '1') throw new HttpError(403, 'Missing X-Git-Desk header')
  return dispatch(ROUTES, { req, res, url, port, onRestart })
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
