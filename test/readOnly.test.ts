// A GET changes nothing (server/http/readOnly.ts): every GET route is called on a real repository,
// and no file of it, .git included, may differ afterwards. The one thing a read may add is a
// git object (a snapshot of the working tree is written to compare with): objects are inert
// until a ref points at them, and gc drops them. A route that asks for a change inside a GET
// is refused.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'

// Reef's own files go to a folder of this test, before any server module reads where they are.
const work = mkdtempSync(join(tmpdir(), 'reef-readonly-'))
process.env.GIT_DESK_HOME = join(work, 'home')
const code = join(work, 'code')
const repoPath = join(code, 'demo')
mkdirSync(repoPath, { recursive: true })

const { git } = await import('../server/git/git.ts')
const { HttpError, dispatch, get, send } = await import('../server/routes/router.ts')
const { ROUTES } = await import('../server/routes/index.ts')
const { addRoot } = await import('../server/storage/store.ts')
const { listRepos } = await import('../server/repos/index.ts')
const { mutateRepository } = await import('../server/git/repository.ts')
const { takeSnapshot } = await import('../server/undo/snapshots.ts')

/** Routes not called here: they reach GitHub, Jira or the web, run a program, or never end. */
const SKIP = new Set([
  '/api/repos/:repo/watch', // an event stream
  '/api/activity', // an event stream
  '/api/repos/:repo/pull-defaults', // gh
  '/api/repos/:repo/commit-pull', // gh
  '/api/repos/:repo/branch-pull', // gh
  '/api/repos/:repo/copilot', // runs copilot --version
  '/api/pulls',
  '/api/pull',
  '/api/pull/raw',
  '/api/pull/file',
  '/api/issues',
  '/api/deployments',
  '/api/version',
  '/api/releases',
  '/api/autostart',
  '/api/folders/suggestions', // scans the home folder
  '/api/ticket',
])
const SKIP_PREFIX = ['/api/jira/', '/api/pull/', '/api/test-runs/', '/api/jobs/']

/** Every file under `dir`, .git included: its path and a hash of what it holds. */
function fingerprint(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name)
      const st = lstatSync(p)
      const key = p.slice(dir.length + 1)
      if (st.isDirectory()) walk(p)
      else if (st.isSymbolicLink()) out[key] = `link:${readlinkSync(p)}`
      else out[key] = createHash('sha1').update(readFileSync(p)).digest('hex')
    }
  }
  walk(dir)
  return out
}

let server: Server
let base = ''
let id = ''
let head = ''
let snap = ''

before(async () => {
  const run = (...args: string[]) => git(repoPath, args)
  await run('init', '-q', '-b', 'main')
  await run('config', 'user.name', 'Test')
  await run('config', 'user.email', 'test@example.invalid')
  writeFileSync(join(repoPath, 'a.txt'), 'hello\nworld\n')
  writeFileSync(join(repoPath, 'README.md'), '# Demo\n\nSee [a](a.txt). TODO: more\n')
  writeFileSync(
    join(repoPath, 'pixel.png'),
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  )
  await run('add', '-A')
  await run('commit', '-qm', 'first')
  writeFileSync(join(repoPath, 'a.txt'), 'hello\nthere\nworld\n')
  await run('commit', '-qam', 'feat: second')
  await run('tag', 'v1')
  await run('branch', 'feature')
  writeFileSync(join(repoPath, 'a.txt'), 'stashed\n')
  await run('stash', '-q')
  writeFileSync(join(repoPath, 'a.txt'), 'hello\nchanged\nworld\n')
  writeFileSync(join(repoPath, 'new.txt'), 'untracked\n')
  head = (await run('rev-parse', 'HEAD')).trim()

  addRoot(code)
  const repo = (await listRepos(true)).find((r) => r.path.endsWith('demo'))!
  id = repo.id
  snap = (await takeSnapshot(repo, true))!.hash
  writeFileSync(join(repoPath, 'a.txt'), 'hello\nchanged again\nworld\n')

  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    dispatch([...ROUTES, readOnlyProbe], { req, res, url, port: 0, onRestart: () => {} }).catch((e: unknown) =>
      e instanceof HttpError ? send(res, e.status, { error: e.message }) : send(res, 500, { error: String(e) }),
    )
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

after(() => {
  server?.close()
  rmSync(work, { recursive: true, force: true })
})

/** A route that wrongly changes a repository from a GET. */
const readOnlyProbe = get('/api/test/change-in-get', async () =>
  mutateRepository(
    (await listRepos()).find((r) => r.id === id)!,
    () => 'changed',
  ),
)

/** The query each route is called with, so it does its real work. */
function query(path: string): string {
  const q: Record<string, string> = {
    grep: '?q=hello',
    file: '?path=a.txt',
    raw: '?path=pixel.png',
    blame: '?path=a.txt',
    history: '?path=a.txt',
    compare: `?from=feature&to=main`,
    commits: '?q=',
    'snapshot-diff': `?hash=${snap}`,
    'snapshot-step': `?hash=${snap}`,
    'branch-test': '?scope=uncommitted',
    search: '?q=demo',
    'code-search': '?q=hello',
  }
  return q[path.split('/').pop()!] ?? ''
}

describe('GET requests', () => {
  it('leave the repository exactly as it was, .git included', async () => {
    const gets = ROUTES.filter(
      (r) => r.method === 'GET' && !SKIP.has(r.path) && !SKIP_PREFIX.some((p) => r.path.startsWith(p)),
    )
    assert.ok(gets.length > 40, `only ${gets.length} GET routes found`)
    const beforeAll = fingerprint(repoPath)
    const failed: string[] = []
    for (const r of gets) {
      const path = r.path.replace(':repo', id).replace(':hash', head).replace(':index', '0')
      const res = await fetch(base + path + query(path))
      await res.arrayBuffer()
      if (res.status >= 500) failed.push(`${r.path} → ${res.status}`)
      const now = fingerprint(repoPath)
      for (const key of Object.keys(now)) if (!(key in beforeAll) && key.startsWith('.git/objects/')) delete now[key]
      assert.deepEqual(now, beforeAll, `${r.path} changed the repository`)
    }
    assert.deepEqual(failed, [], 'GET routes that failed (so did not really run)')
  })

  it('cannot ask for a change to a repository', async () => {
    const { assertWritable, inBackground, readOnly } = await import('../server/git/readOnly.ts')
    // a timer a GET starts in the background keeps its right to change things
    const late = await readOnly(() =>
      inBackground(() => new Promise((done) => setTimeout(() => done(assertWritable('A change')), 1))),
    )
    assert.equal(late, undefined)

    const res = await fetch(`${base}/api/test/change-in-get`)
    assert.equal(res.status, 500)
    assert.match(((await res.json()) as { error: string }).error, /changes need a POST/)
  })
})
