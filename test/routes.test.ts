// The API's route table (server/routes) and how a request finds its route (server/http/router.ts).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, describe, it } from 'node:test'
import { Readable } from 'node:stream'
import type { IncomingMessage } from 'node:http'
import { contentPolicy } from '../server/http/server.ts'
import {
  HttpError,
  SENT,
  dispatch,
  duplicates,
  get,
  post,
  readBody,
  send,
  type Route,
} from '../server/routes/router.ts'
import { ROUTES } from '../server/routes/index.ts'

describe('the route table', () => {
  it('has each method and path once', () => {
    assert.deepEqual(duplicates(ROUTES), [])
  })

  it('has a route for every call the UI makes', () => {
    const calls = clientCalls(readFileSync(new URL('../src/lib/api/api.ts', import.meta.url), 'utf8'))
    assert.ok(calls.length > 100, `read only ${calls.length} calls from api.ts`)
    const missing = calls.filter((c) => !ROUTES.some((r) => r.method === c.method && fits(r.segments, c.segments)))
    assert.deepEqual(
      missing.map((c) => `${c.method} ${c.segments.join('/')}`),
      [],
    )
  })
})

/** A `${…}` in a path the UI builds: any value. */
const ANY = '\0'

/** Every `call<…>(path, { body })` in api.ts: its method and the path's segments. */
function clientCalls(source: string) {
  const out: { method: string; segments: string[] }[] = []
  for (const m of source.matchAll(/call<[\s\S]*?>\(\s*(['`])(.*?)\1(\s*,\s*\{\s*body)?/gs)) {
    const path = fill(m[2].replace(/\$\{repo\(\w+\)\}/g, '/api/repos/${id}')).split('?')[0]
    // a `${…}` stuck to a word only adds a query string: /api/version${check ? '?check' : ''}
    const segments = path.split('/').map((s) => (s !== ANY && s.endsWith(ANY) ? s.replaceAll(ANY, '') : s))
    out.push({ method: m[3] ? 'POST' : 'GET', segments })
  }
  return out
}

/** Replaces each `${…}` (braces inside it included) with ANY. */
function fill(template: string): string {
  let out = ''
  for (let i = 0; i < template.length; i++) {
    if (template.startsWith('${', i)) {
      let depth = 0
      for (i += 1; i < template.length; i++) {
        if (template[i] === '{') depth++
        else if (template[i] === '}' && --depth === 0) break
      }
      out += ANY
    } else out += template[i]
  }
  return out
}

function fits(route: string[], call: string[]): boolean {
  return (
    route.length === call.length && route.every((s, i) => (s.startsWith(':') ? true : s === call[i] && call[i] !== ANY))
  )
}

describe('dispatch', () => {
  const routes: Route[] = [
    get('/api/hello', (c) => ({ hello: c.q.get('name') })),
    post('/api/echo', (c) => c.body),
    get('/api/repos/:repo/thing', (c) => ({ repo: c.params.repo })),
    get('/api/raw', (c) => {
      c.res.writeHead(200, { 'content-type': 'text/plain' })
      c.res.end('raw')
      return SENT
    }),
    get('/api/fail', () => {
      throw new HttpError(400, 'nope')
    }),
  ]
  let server: Server
  let base = ''
  before(async () => {
    server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      dispatch(routes, { req, res, url, port: 0, onRestart: () => {} }).catch((e: unknown) =>
        e instanceof HttpError ? send(res, e.status, { error: e.message }) : send(res, 500, { error: String(e) }),
      )
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  after(() => server.close())

  const json = { 'content-type': 'application/json' }

  it('sends what the handler returns as JSON', async () => {
    const res = await fetch(`${base}/api/hello?name=reef`)
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { hello: 'reef' })
  })

  it('gives a POST handler its parsed body', async () => {
    const res = await fetch(`${base}/api/echo`, { method: 'POST', headers: json, body: '{"a":1}' })
    assert.deepEqual(await res.json(), { a: 1 })
  })

  it('refuses a POST body that is not JSON', async () => {
    const res = await fetch(`${base}/api/echo`, { method: 'POST', body: 'a=1' })
    assert.equal(res.status, 415)
  })

  it('rejects malformed JSON and array bodies as bad requests', async () => {
    for (const body of ['{', '[]']) {
      const res = await fetch(`${base}/api/echo`, { method: 'POST', headers: json, body })
      assert.equal(res.status, 400)
    }
  })

  it('passes path parameters that fit their pattern, and nothing else', async () => {
    assert.deepEqual(await (await fetch(`${base}/api/repos/0123456789/thing`)).json(), { repo: '0123456789' })
    assert.equal((await fetch(`${base}/api/repos/not-an-id/thing`)).status, 404)
  })

  it('answers 404 for an unknown path and 405 for a known path with the wrong method', async () => {
    assert.equal((await fetch(`${base}/api/nowhere`)).status, 404)
    assert.equal((await fetch(`${base}/api/echo`)).status, 405)
  })

  it('leaves the response alone when the handler sent it', async () => {
    const res = await fetch(`${base}/api/raw`)
    assert.equal(await res.text(), 'raw')
  })

  it('lets a handler refuse with its own status', async () => {
    const res = await fetch(`${base}/api/fail`)
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { error: 'nope' })
  })
})

describe('readBody', () => {
  const request = (chunks: Buffer[], headers: Record<string, string> = {}) =>
    Object.assign(Readable.from(chunks), {
      headers: { 'content-type': 'application/json', ...headers },
    }) as unknown as IncomingMessage

  it('keeps a character whole when the chunks split it', async () => {
    const bytes = Buffer.from(JSON.stringify({ text: 'Привет 👋' }))
    const cut = bytes.indexOf(Buffer.from('👋')) + 2 // inside the emoji's four bytes
    const body = await readBody(request([bytes.subarray(0, cut), bytes.subarray(cut)]))
    assert.deepEqual(body, { text: 'Привет 👋' })
  })

  it('counts bytes, not characters, and refuses a body over the limit', async () => {
    const bytes = Buffer.from(JSON.stringify({ text: 'ж'.repeat(60) })) // 120 bytes of text
    await assert.rejects(readBody(request([bytes]), 100), (e: unknown) => e instanceof HttpError && e.status === 413)
    await assert.rejects(
      readBody(request([], { 'content-length': '101' }), 100),
      (e: unknown) => e instanceof HttpError && e.status === 413,
    )
  })
})

describe('the page policy', () => {
  it('allows no inline script and no framing, and lets the terminal reach its own server', () => {
    const csp = contentPolicy('localhost:4321')
    assert.match(csp, /script-src 'self'(;|$)/)
    assert.match(csp, /frame-ancestors 'none'/)
    assert.match(csp, /object-src 'none'/)
    assert.match(csp, /connect-src 'self' ws:\/\/localhost:4321/)
  })
})
