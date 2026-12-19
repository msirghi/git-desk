// The local HTTP server. Listens on 127.0.0.1 only, and every API call needs:
//  - a Host of localhost / 127.0.0.1 (stops DNS-rebinding sites),
//  - the session cookie, set from a one-time link printed in the terminal (login.ts); it
//    carries an HMAC with an expiry, never the token: other localhost ports can read it,
//  - no Sec-Fetch-Site other than same-origin: a page on another localhost port counts as the
//    same site for cookies, and is refused here, whatever it asks for,
//  - for writes, the X-Reef header and a JSON body (forces a CORS preflight that we never allow).
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { scheduleFetch } from '../repos/index.ts'
import { GitError } from '../git/index.ts'
import { GhError } from '../github/index.ts'
import { JiraError } from '../jira/index.ts'
import { HttpError, dispatch, send, ROUTES } from '../routes/index.ts'
import { scheduleSnapshots } from '../undo/index.ts'
import { RootError } from '../storage/index.ts'
import { attachTerminal, redeemTicket } from '../terminal/index.ts'
import { acceptWebSocket } from '../terminal/index.ts'
import { PROOF_PATH, SESSION_MS, loginChecker, proofOf, same, sessionValue, validSession } from './login.ts'

// Cookies on localhost are shared by every port: name it per port so two copies
// (say, a test one and the real one) never sign each other out.
const cookieName = (port: number) => `reef_${port}`
/** The cookie of a version from before 1.2 (Reef's old name): still signs in, and opening the page swaps it for the new one. */
const legacyCookieName = (port: number) => `git_desk_${port}`
/** How long a browser stays signed in without opening Reef; every visit starts it again. */
const COOKIE_AGE = SESSION_MS / 1000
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

function cookie(req: IncomingMessage, name: string): string {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return ''
}

/**
 * Where the browser says a request comes from: only this page itself (same-origin) or you
 * (none: typed, a bookmark, the terminal's link). Old browsers send nothing: let them be.
 */
export function fromThisApp(req: IncomingMessage): boolean {
  const site = req.headers['sec-fetch-site']
  return site === undefined || site === 'same-origin' || site === 'none'
}

/** An API call, signed in: writes need the X-Reef header; the route table does the rest (routes/). */
function api(req: IncomingMessage, res: ServerResponse, url: URL, onRestart: () => void, port: number) {
  const method = req.method ?? 'GET'
  if (method !== 'GET' && req.headers['x-reef'] !== '1') throw new HttpError(403, 'Missing X-Reef header')
  return dispatch(ROUTES, { req, res, url, port, onRestart })
}

/**
 * The page's own rules: scripts only from this server, never inline, never framed by
 * another site. A slip in sanitizing a README or a Jira comment then still cannot run
 * script with your session. Pictures may come from the web (Markdown, after a click).
 */
export function contentPolicy(host: string): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src 'self' ws://${host}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}

/** Sent with every page and file: no sniffing, no referrer, no framing. */
const BASE_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
}

function serveStatic(res: ServerResponse, root: string, pathname: string, host: string) {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    throw new HttpError(400, 'Bad path')
  }
  const safe = normalize(decoded).replace(/^([/\\])+/, '')
  let file = join(root, safe)
  if (!file.startsWith(root + sep) && file !== root) file = join(root, 'index.html')
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
  const immutable = file.includes(`${sep}assets${sep}`)
  res.writeHead(200, {
    ...BASE_HEADERS,
    ...(extname(file) === '.html' ? { 'content-security-policy': contentPolicy(host) } : {}),
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  res.end(readFileSync(file))
}

const LOCKED_PAGE = `<!doctype html><meta charset="utf-8"><title>Reef</title>
<body style="font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#555">
<p>Run <b>reef</b> in a terminal: it opens a link that signs this browser in.</p></body>`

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
  const signIn = loginChecker(opts.token)
  /**
   * Versions before 1.3 put the token itself in the cookie (under either name): it still
   * signs in, and opening the page swaps it for a session cookie (and clears the old name).
   */
  const oldCookie = (req: IncomingMessage) =>
    same(cookie(req, cookieName(opts.port)), opts.token) || same(cookie(req, legacyCookieName(opts.port)), opts.token)
  const signedIn = (req: IncomingMessage) =>
    validSession(opts.token, cookie(req, cookieName(opts.port))) || oldCookie(req)
  const sessionCookies = (req?: IncomingMessage) => [
    `${cookieName(opts.port)}=${sessionValue(opts.token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${COOKIE_AGE}`,
    ...(req && cookie(req, legacyCookieName(opts.port))
      ? [`${legacyCookieName(opts.port)}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`]
      : []),
  ]
  const server = createServer(async (req, res) => {
    try {
      const host = (req.headers.host ?? '').replace(/:\d+$/, '')
      if (!LOCAL_HOSTS.has(host)) throw new HttpError(403, 'Forbidden host')
      const url = new URL(req.url ?? '/', 'http://localhost')

      // `reef` asks before it opens a link here: is this the Reef that holds the token?
      if (url.pathname === PROOF_PATH) {
        const n = url.searchParams.get('n') ?? ''
        if (!/^[0-9a-f]{32}$/.test(n)) throw new HttpError(400, 'Bad nonce')
        return send(res, 200, { proof: proofOf(opts.token, n) })
      }

      if (url.pathname === '/auth') {
        if (!fromThisApp(req)) throw new HttpError(403, 'Open the link from the terminal')
        if (!signIn(url.searchParams))
          throw new HttpError(403, 'This sign-in link has expired or was used already: run reef again')
        res.writeHead(302, {
          ...BASE_HEADERS,
          'cache-control': 'no-store',
          'set-cookie': sessionCookies(req),
          location: '/',
        })
        return res.end()
      }

      const authed = signedIn(req)
      if (url.pathname.startsWith('/api/')) {
        if (!fromThisApp(req)) throw new HttpError(403, 'Requests from other pages are refused')
        if (!authed) throw new HttpError(401, 'Not signed in: run reef in a terminal')
        return await api(req, res, url, opts.onRestart, opts.port)
      }
      if (!opts.staticDir) throw new HttpError(404, 'UI is served by Vite in dev')
      if (!authed && (url.pathname === '/' || url.pathname === '/index.html')) {
        res.writeHead(401, {
          ...BASE_HEADERS,
          'content-security-policy': contentPolicy(req.headers.host ?? host),
          'content-type': 'text/html; charset=utf-8',
        })
        return res.end(LOCKED_PAGE)
      }
      // the page itself: staying in Reef keeps you signed in
      if (authed && (url.pathname === '/' || url.pathname === '/index.html'))
        res.setHeader('set-cookie', sessionCookies(req))
      return serveStatic(res, opts.staticDir, url.pathname, req.headers.host ?? host)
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
  // to localhost, and it can't carry the X-Reef header. So, besides the Host and the
  // cookie: the Origin must be the app's own (a browser sets it, a page can't), and a
  // one-time ticket from POST /api/terminals (which has every usual check) is required.
  server.on('upgrade', (req, socket, head) => {
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`)
    socket.on('error', () => {})
    const host = (req.headers.host ?? '').replace(/:\d+$/, '')
    if (!LOCAL_HOSTS.has(host)) return refuse('403 Forbidden')
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname !== '/api/terminals/ws') return refuse('404 Not Found')
    if (!opts.origins.includes(req.headers.origin ?? '') || !fromThisApp(req)) return refuse('403 Forbidden')
    const authed = signedIn(req)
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
