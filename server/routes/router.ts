// The API's routing: a route is a method, a path template and a handler. Handlers get the
// request already checked (see server.ts) and its JSON body already read; what they return
// is sent as JSON. The helpers below read a body's fields and refuse bad ones with a 400.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { imageType } from '../files/index.ts'
import { findRepo, summarize } from '../repos/index.ts'
import { readOnly, mutateRepository, trustRepository, type RepoRef } from '../git/index.ts'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface Ctx {
  req: IncomingMessage
  res: ServerResponse
  url: URL
  /** The query string. */
  q: URLSearchParams
  /** Values of the path's :params. */
  params: Record<string, string>
  /** The JSON body of a POST; empty for a GET. */
  body: Record<string, unknown>
  port: number
  onRestart: () => void
}

/** Returned by a handler that wrote the response itself (an image, an event stream). */
export const SENT = Symbol('sent')

type Handler = (c: Ctx) => unknown
type Method = 'GET' | 'POST'

export interface Route {
  method: Method
  path: string
  segments: string[]
  handler: Handler
}

/** What each :param in a path may be. */
const PARAMS: Record<string, RegExp> = {
  repo: /^[0-9a-f]{10}$/,
  hash: /^[0-9a-f]{4,40}$/,
  index: /^\d+$/,
  run: /^[0-9a-f]{12}$/,
  job: /^[0-9a-f]{12}$/,
  file: /^[\w.-]+$/,
}

function route(method: Method, path: string, handler: Handler): Route {
  const segments = path.split('/')
  for (const s of segments)
    if (s.startsWith(':') && !PARAMS[s.slice(1)]) throw new Error(`Unknown parameter ${s} in ${path}`)
  return { method, path, segments, handler }
}

export const get = (path: string, handler: Handler) => route('GET', path, handler)
export const post = (path: string, handler: Handler) => route('POST', path, handler)

type RepoHandler = (repo: RepoRef, c: Ctx) => unknown
/** A route under /api/repos/<id>/: the handler gets the repository. */
export const repoGet = (action: string, handler: RepoHandler) =>
  get(`/api/repos/:repo/${action}`, async (c) => handler(await findRepo(c.params.repo), c))
export const repoPost = (action: string, handler: RepoHandler) =>
  post(`/api/repos/:repo/${action}`, async (c) => {
    const repo = await findRepo(c.params.repo)
    trustRepository(repo.path) // you act on it: its own programs may run from now on (git/trust.ts)
    return mutateRepository(repo, () => handler(repo, c))
  })

/** A change to a repository that answers with its fresh summary. */
export const repoChange = (action: string, run: (repo: RepoRef, c: Ctx) => unknown) =>
  repoPost(action, async (repo, c) => {
    await run(repo, c)
    return summarize(repo)
  })

function match(segments: string[], parts: string[]): Record<string, string> | null {
  if (segments.length !== parts.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]
    if (s.startsWith(':')) {
      if (!PARAMS[s.slice(1)].test(parts[i])) return null
      params[s.slice(1)] = parts[i]
    } else if (s !== parts[i]) return null
  }
  return params
}

/** Finds the route for a request and runs it: 404 when no path matches, 405 when only the method is wrong. */
export async function dispatch(routes: Route[], c: Omit<Ctx, 'q' | 'params' | 'body'>) {
  const method = c.req.method ?? 'GET'
  const parts = c.url.pathname.split('/')
  let pathFound = false
  for (const r of routes) {
    const params = match(r.segments, parts)
    if (!params) continue
    if (r.method !== method) {
      pathFound = true
      continue
    }
    const body = method === 'POST' ? await readBody(c.req) : {}
    const ctx = { ...c, q: c.url.searchParams, params, body }
    // a GET only reads: see readOnly.ts
    const out = await (method === 'GET' ? readOnly(() => r.handler(ctx)) : r.handler(ctx))
    if (out !== SENT) send(c.res, 200, out)
    return
  }
  throw pathFound ? new HttpError(405, 'Method not allowed') : new HttpError(404, 'Not found')
}

/** Paths that more than one route claims for the same method: a mistake in the table. */
export function duplicates(routes: Route[]): string[] {
  const seen = new Set<string>()
  const twice: string[] = []
  for (const r of routes) {
    const key = `${r.method} ${r.path}`
    if (seen.has(key)) twice.push(key)
    seen.add(key)
  }
  return twice
}

export function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(JSON.stringify(body))
}

/** The largest JSON body taken, in bytes: room for a file the editor saves (4 MB, escaped). */
export const MAX_BODY = 12 * 1024 * 1024

/** Reads the body as bytes and decodes it once, so a character split between two chunks stays whole. */
export async function readBody(req: IncomingMessage, max = MAX_BODY): Promise<Record<string, unknown>> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'JSON expected')
  if (Number(req.headers['content-length'] ?? 0) > max) throw new HttpError(413, 'Body too large')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > max) throw new HttpError(413, 'Body too large')
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks, size).toString('utf8')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw || '{}')
  } catch {
    throw new HttpError(400, 'Invalid JSON body')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new HttpError(400, 'Bad body')
  return parsed as Record<string, unknown>
}

/** An image from a repository: shown in <img> only; the CSP keeps an SVG's scripts from running. */
export function sendImage(res: ServerResponse, path: string, bytes: Buffer): typeof SENT {
  res.writeHead(200, {
    'content-type': imageType(path) ?? 'application/octet-stream',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-cache',
  })
  res.end(bytes)
  return SENT
}

/** Server-sent events: `start` subscribes and gets `emit`; what it returns unsubscribes when the page goes. */
export function eventStream(c: Ctx, start: (emit: (data: string) => void) => () => void): typeof SENT {
  c.res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
  c.res.write(': watching\n\n')
  const stop = start((data) => c.res.write(`data: ${data}\n\n`))
  const ping = setInterval(() => c.res.write(': ping\n\n'), 25_000)
  c.req.on('close', () => {
    clearInterval(ping)
    stop()
  })
  return SENT
}

// Reading a body's fields.

/** A required, non-empty string. */
export function str(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v) throw new HttpError(400, `${field} is required`)
  return v
}

/** A string, or `fallback` when it is not one. */
export const text = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)

/** A string, or undefined when it is not one (a setting left as it is). */
export const optText = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)

/** The strings of an array; nothing when it is not one. */
export const strs = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

/** An object, or null. */
export const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : null

/** A required string that must be one of `options`. */
export function oneOf<T extends string>(v: unknown, field: string, options: readonly T[], message: string): T {
  const s = str(v, field)
  if (!(options as readonly string[]).includes(s)) throw new HttpError(400, message)
  return s as T
}
