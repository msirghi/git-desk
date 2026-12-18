// The UI's folders keep to docs/REACT_CODING_STANDARDS.md §2: code lives in a feature, in ui/ or
// in lib/; a feature reaches another only through its index.ts, with no cycle between them; and
// ui/ and lib/ know nothing of features or of the app.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative, sep } from 'node:path'
import { describe, it } from 'node:test'

const SRC = join(import.meta.dirname, '..', 'src')
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\bvi\.mock\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : /\.tsx?$/.test(name) ? [path] : []
  })
}

function resolve(from: string, spec: string): string | null {
  const base = normalize(join(dirname(from), spec))
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')])
    if (/\.tsx?$/.test(c) && existsSync(c) && statSync(c).isFile()) return c
  return null
}

/** src/features/<name>/… → name; the top folder of src for the rest. */
const parts = (path: string) => relative(SRC, path).split(sep)
const featureOf = (path: string) => (parts(path)[0] === 'features' ? parts(path)[1] : null)
const areaOf = (path: string) => parts(path)[0]
const isIndex = (path: string, feature: string) => normalize(path) === join(SRC, 'features', feature, 'index.ts')

const files = walk(SRC)
const imports = files.flatMap((from) =>
  [...readFileSync(from, 'utf8').matchAll(IMPORT)].flatMap((m) => {
    const to = resolve(from, m[1])
    return to ? [{ from, to }] : []
  }),
)
const show = ({ from, to }: { from: string; to: string }) => `${relative(SRC, from)} → ${relative(SRC, to)}`

describe('the UI folders', () => {
  it('have no code outside features, ui, lib and app', () => {
    const allowed = new Set(['features', 'ui', 'lib', 'app', 'test'])
    const stray = files.filter((f) => parts(f).length > 1 && !allowed.has(areaOf(f))).map((f) => relative(SRC, f))
    assert.deepEqual(stray, [])
  })

  it('let a feature reach another only through its index.ts', () => {
    const bad = imports.filter(({ from, to }) => {
      const mine = featureOf(from)
      const theirs = featureOf(to)
      return mine && theirs && mine !== theirs && !isIndex(to, theirs)
    })
    assert.deepEqual(bad.map(show), [])
  })

  it('let the app reach a feature only through its index.ts', () => {
    const bad = imports.filter(({ from, to }) => {
      const theirs = featureOf(to)
      return !featureOf(from) && areaOf(from) !== 'test' && theirs && !isIndex(to, theirs)
    })
    assert.deepEqual(bad.map(show), [])
  })

  it('keep ui/ and lib/ free of features and the app', () => {
    const bad = imports.filter(
      ({ from, to }) => ['ui', 'lib'].includes(areaOf(from)) && ['features', 'app'].includes(areaOf(to)),
    )
    assert.deepEqual(bad.map(show), [])
  })

  it('have no cycle between features', () => {
    const uses = new Map<string, Set<string>>()
    for (const { from, to } of imports) {
      const a = featureOf(from)
      const b = featureOf(to)
      if (a && b && a !== b && !/\.test\.tsx?$/.test(from)) uses.set(a, (uses.get(a) ?? new Set()).add(b))
    }
    const cycles: string[] = []
    const visit = (node: string, path: string[]) => {
      for (const next of uses.get(node) ?? []) {
        if (path.includes(next)) cycles.push([...path.slice(path.indexOf(next)), next].join(' → '))
        else visit(next, [...path, next])
      }
    }
    for (const node of uses.keys()) visit(node, [node])
    assert.deepEqual([...new Set(cycles)], [])
  })
})
