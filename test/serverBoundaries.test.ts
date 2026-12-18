// The server's folders keep to docs/SERVER_CODING_STANDARDS.md §2: every file lives in a domain
// folder; a domain reaches another only through that domain's index.ts; and the domains stand in
// layers, each importing only from the layers below it, so nothing loads in a circle. Files stay
// short.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative, sep } from 'node:path'
import { describe, it } from 'node:test'

const SERVER = join(import.meta.dirname, '..', 'server')

/** Lowest first. A domain may import from any layer below its own, never from its own or above. */
export const LAYERS: string[][] = [
  ['storage', 'platform'],
  ['git', 'app'],
  ['scripts'],
  ['files'],
  ['repos'],
  ['github', 'undo', 'terminal', 'todos'],
  ['copilot'],
  ['jira'],
  ['verify', 'housekeeping'],
  ['routes'],
  ['http'],
]
/** Files over the 300-line cap today, with their length: they may shrink, never grow. */
const OVER_CAP: Record<string, number> = { 'github/pulls.ts': 392, 'git/git.ts': 370 }
const CAP = 300

const layerOf = new Map(LAYERS.flatMap((names, i) => names.map((n) => [n, i] as const)))

const IMPORT = /(?:^import\s[^'"]*?from\s+|^export\s[^'"]*?from\s+|\bimport\(\s*)['"](\.{1,2}\/[^'"]+)['"]/gms

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : name.endsWith('.ts') ? [path] : []
  })
}

const parts = (path: string) => relative(SERVER, path).split(sep)
/** server/<domain>/… → domain; null for server/index.ts, the entry point. */
const domainOf = (path: string) => (parts(path).length > 1 ? parts(path)[0] : null)
const isIndex = (path: string, domain: string) => normalize(path) === join(SERVER, domain, 'index.ts')

const files = walk(SERVER)
const imports = files.flatMap((from) =>
  [...readFileSync(from, 'utf8').matchAll(IMPORT)].flatMap((m) => {
    const to = normalize(join(dirname(from), m[1]))
    return existsSync(to) && to.startsWith(SERVER) ? [{ from, to }] : []
  }),
)
const show = ({ from, to }: { from: string; to: string }) => `${relative(SERVER, from)} → ${relative(SERVER, to)}`

describe('the server folders', () => {
  it('have every file in a domain folder, and every domain in a layer', () => {
    const loose = files.filter((f) => !domainOf(f) && parts(f)[0] !== 'index.ts').map((f) => relative(SERVER, f))
    assert.deepEqual(loose, [])
    const unplaced = [...new Set(files.map(domainOf).filter((d) => d && !layerOf.has(d)))]
    assert.deepEqual(unplaced, [], 'add the new domain to LAYERS')
  })

  it('give every domain an index.ts', () => {
    const missing = [...layerOf.keys()].filter((d) => !existsSync(join(SERVER, d, 'index.ts')))
    assert.deepEqual(missing, [])
  })

  it('let a domain reach another only through its index.ts', () => {
    const bad = imports.filter(({ from, to }) => {
      const mine = domainOf(from)
      const theirs = domainOf(to)
      return theirs && mine !== theirs && !isIndex(to, theirs)
    })
    assert.deepEqual(bad.map(show), [])
  })

  it('let a domain import only from the layers below it', () => {
    const bad = imports.filter(({ from, to }) => {
      const mine = domainOf(from)
      const theirs = domainOf(to)
      if (!mine || !theirs || mine === theirs) return false
      return layerOf.get(theirs)! >= layerOf.get(mine)!
    })
    assert.deepEqual(bad.map(show), [])
  })

  it('keep files under 300 lines', () => {
    const long = files.flatMap((f) => {
      const name = relative(SERVER, f).split(sep).join('/')
      const lines = readFileSync(f, 'utf8').split('\n').length - 1
      return lines > (OVER_CAP[name] ?? CAP) ? [`${name}: ${lines} lines`] : []
    })
    assert.deepEqual(long, [])
  })
})
