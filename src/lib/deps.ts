// Dependency changes read from a diff: package.json as "react 19.1 → 19.2", and a lock file as
// "12 updated, 3 added", so a review doesn't wade through thousands of lock lines.
import type { FileChange } from '../../shared/types/index.ts'

export interface DepChange {
  name: string
  from?: string
  to?: string
  /** dependencies, devDependencies… when the diff shows it. */
  section?: string
  major?: boolean
}

export interface DepsSummary {
  kind: 'manifest' | 'lock'
  changes: DepChange[]
  /** The diff was cut: there may be more. */
  partial: boolean
}

const SECTION =
  /"(dependencies|devDependencies|peerDependencies|optionalDependencies|engines|resolutions|overrides|catalog)"\s*:\s*\{/
const ENTRY = /^\s*"((?:@[^"/]+\/)?[^"@]+)"\s*:\s*"([^"]+)"\s*,?\s*$/
const NOT_DEPS = new Set([
  'name',
  'version',
  'description',
  'main',
  'module',
  'types',
  'type',
  'license',
  'packageManager',
])
const RANGE = /^(?:[\^~<>=*]|\d|workspace:|npm:|catalog:|link:|file:|latest$|next$)/

const majorOf = (v?: string) => /(\d+)/.exec(v ?? '')?.[1]
const isMajor = (a?: string, b?: string) => !!a && !!b && majorOf(a) !== majorOf(b) && majorOf(a) !== '0'

/** Removed and added versions by name → updated, added and removed packages. */
function pair(removed: Map<string, string>, added: Map<string, string>, sections = new Map<string, string>()) {
  const out: DepChange[] = []
  for (const [name, to] of added) {
    const from = removed.get(name)
    if (from === to) continue
    out.push({ name, from, to, section: sections.get(name), major: isMajor(from, to) })
  }
  for (const [name, from] of removed) if (!added.has(name)) out.push({ name, from, section: sections.get(name) })
  const rank = (c: DepChange) => (c.from && c.to ? 0 : c.to ? 1 : 2)
  return out.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

function manifest(f: FileChange): DepChange[] {
  const removed = new Map<string, string>()
  const added = new Map<string, string>()
  const sections = new Map<string, string>()
  for (const h of f.hunks) {
    let section = SECTION.exec(h.header)?.[1]
    for (const l of h.lines) {
      const s = SECTION.exec(l.text)?.[1]
      if (s) section = s
      else if (/^\s*\}/.test(l.text)) section = undefined
      const m = ENTRY.exec(l.text)
      if (!m || NOT_DEPS.has(m[1]) || !RANGE.test(m[2]) || l.type === 'ctx') continue
      ;(l.type === 'add' ? added : removed).set(m[1], m[2])
      if (section) sections.set(m[1], section)
    }
  }
  return pair(removed, added, sections)
}

/** pnpm-lock.yaml: "  name@1.2.3:" or "  '@scope/name@1.2.3':" under packages / snapshots. */
const PNPM = /^ {2}'?((?:@[^@/'\s]+\/)?[^@'\s]+)@(\d[^'():\s]*)/
/** yarn.lock: a block header, then "  version "1.2.3"". */
const YARN_HEAD = /^"?((?:@[^@/"\s]+\/)?[^@"\s]+)@/
const YARN_VERSION = /^ {2}version:? "?([^"\s]+)"?/
/** package-lock.json: "node_modules/name": {, then "version": "1.2.3". */
const NPM_HEAD = /"(?:[^"]*node_modules\/)((?:@[^/"]+\/)?[^/"]+)"\s*:\s*\{/
const NPM_VERSION = /^\s*"version"\s*:\s*"([^"]+)"/

function lock(f: FileChange): DepChange[] {
  const name = f.path.split('/').pop()
  const removed = new Map<string, string>()
  const added = new Map<string, string>()
  for (const h of f.hunks) {
    let current: string | undefined
    for (const l of h.lines) {
      if (name === 'pnpm-lock.yaml') {
        const m = PNPM.exec(l.text)
        if (m && l.type !== 'ctx') (l.type === 'add' ? added : removed).set(m[1], m[2])
        continue
      }
      const head = name === 'yarn.lock' ? YARN_HEAD.exec(l.text) : NPM_HEAD.exec(l.text)
      if (head) {
        current = head[1]
        continue
      }
      const v = (name === 'yarn.lock' ? YARN_VERSION : NPM_VERSION).exec(l.text)
      if (v && current && l.type !== 'ctx') (l.type === 'add' ? added : removed).set(current, v[1])
    }
  }
  return pair(removed, added)
}

const LOCKS = new Set(['pnpm-lock.yaml', 'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock'])

export function depsOf(f: FileChange): DepsSummary | null {
  const base = f.path.split('/').pop() ?? ''
  if (base === 'package.json') {
    const changes = manifest(f)
    return changes.length ? { kind: 'manifest', changes, partial: f.truncated } : null
  }
  if (LOCKS.has(base)) {
    const changes = lock(f)
    return changes.length ? { kind: 'lock', changes, partial: f.truncated } : null
  }
  return null
}

export const npmLink = (name: string) => `https://www.npmjs.com/package/${name}?activeTab=versions`
