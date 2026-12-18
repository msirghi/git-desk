// What a change can break: the files that import a changed file, and the tests to run for
// it. JavaScript and TypeScript only: imports are found with git grep and resolved by path,
// with the "paths" aliases of the nearest tsconfig.json / jsconfig.json.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import type { Impact, ImpactFile, Job } from '../shared/types.ts'
import { GIT_ENV, GitError } from './git.ts'
import type { RepoRef } from './repos.ts'
import { scriptsOf, startJob } from './scripts.ts'

const CODE = /\.(m|c)?[jt]sx?$|\.(vue|svelte)$/
const EXTS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.vue', '.svelte']
const isTest = (p: string) =>
  !/(^|\/)(__mocks__|mocks|fixtures|__fixtures__)\//.test(p) &&
  /(^|\/)__tests__\/|[._-](test|spec)\.[cm]?[jt]sx?$/.test(p)
const SPEC =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+|\bexport\s+\*\s+from\s*)['"`]([^'"`]+)['"`]/g
const MAX_IMPORTERS = 200

const noExt = (p: string) => p.replace(/\.(d\.)?[cm]?[jt]sx?$|\.(vue|svelte)$/, '')

function run(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve) => {
    execFile('git', args, { cwd, env: GIT_ENV, timeout: 15_000, maxBuffer: 32 * 1024 * 1024 }, (_e, out) =>
      resolve(out ?? ''),
    )
  })
}

/** JSON with comments and trailing commas (tsconfig) to plain JSON; strings stay as they are. */
function stripJsonc(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') {
      const start = i
      for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === '\\') i++
      out += text.slice(start, i + 1)
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
      out += '\n'
    } else if (c === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2)
      if (i < 0) break
      i++
    } else out += c
  }
  return out.replace(/,(\s*[}\]])/g, '$1')
}

interface Aliases {
  dir: string
  base: string
  paths: [string, string[]][]
}

/** The "paths" of the tsconfig/jsconfig nearest to a file (cached per folder). */
function aliasesFor(root: string, file: string, cache: Map<string, Aliases | null>): Aliases | null {
  let dir = posix.dirname(file)
  const seen: string[] = []
  for (;;) {
    if (cache.has(dir)) {
      const found = cache.get(dir) ?? null
      for (const d of seen) cache.set(d, found)
      return found
    }
    seen.push(dir)
    for (const name of ['tsconfig.json', 'jsconfig.json']) {
      const full = posix.join(root, dir, name)
      if (!existsSync(full)) continue
      let found: Aliases | null = null
      try {
        // tsconfig allows comments and trailing commas
        const text = stripJsonc(readFileSync(full, 'utf8'))
        const o = (JSON.parse(text) as { compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> } })
          .compilerOptions
        if (o?.paths || o?.baseUrl)
          found = { dir, base: posix.join(dir, o.baseUrl ?? '.'), paths: Object.entries(o.paths ?? {}) }
      } catch {
        /* unreadable config: no aliases */
      }
      for (const d of seen) cache.set(d, found)
      return found
    }
    if (dir === '.' || dir === '') {
      for (const d of seen) cache.set(d, null)
      return null
    }
    dir = posix.dirname(dir)
  }
}

/** Where an import specifier points, without extension; null for a package. */
function resolve(spec: string, importer: string, a: Aliases | null): string[] {
  if (spec.startsWith('.')) return [posix.normalize(posix.join(posix.dirname(importer), spec))]
  const out: string[] = []
  for (const [pattern, targets] of a?.paths ?? []) {
    const star = pattern.indexOf('*')
    const prefix = star < 0 ? pattern : pattern.slice(0, star)
    const suffix = star < 0 ? '' : pattern.slice(star + 1)
    if (star < 0 ? spec !== pattern : !(spec.startsWith(prefix) && spec.endsWith(suffix))) continue
    const middle = star < 0 ? '' : spec.slice(prefix.length, spec.length - suffix.length)
    for (const t of targets) out.push(posix.normalize(posix.join(a?.base ?? '.', t.replace('*', middle))))
  }
  if (!out.length && a && a.base) out.push(posix.normalize(posix.join(a.base, spec)))
  return out
}

const points = (target: string, resolved: string) => {
  const r = noExt(resolved)
  const t = noExt(target)
  return r === t || `${r}/index` === t
}

async function importersOf(
  repo: RepoRef,
  target: string,
  cache: Map<string, Aliases | null>,
): Promise<ImpactFile['importers']> {
  const stem = posix.basename(noExt(target))
  const name = stem === 'index' ? posix.basename(posix.dirname(target)) : stem
  // the specifier ends with the file's name (or its folder's, for index files)
  const out = await run(repo.path, [
    'grep',
    '-n',
    '-I',
    '--untracked',
    '--full-name',
    '-E',
    '-e',
    `['"\`][^'"\`]*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/index)?(\\.[a-z]+)?['"\`]`,
    '--',
    ...EXTS.map((e) => `*${e}`),
  ])
  const found: ImpactFile['importers'] = []
  for (const l of out.split('\n')) {
    const m = /^(.+?):(\d+):(.*)$/.exec(l)
    if (!m || m[1] === target) continue
    const [, path, line, text] = m
    for (const s of text.matchAll(SPEC)) {
      const spec = s[1]
      const sure = resolve(spec, path, aliasesFor(repo.path, path, cache)).some((r) => points(target, r))
      // a package-style path that ends like the file: probably it, through an alias we don't know
      const maybe =
        !sure &&
        !spec.startsWith('.') &&
        spec.includes('/') &&
        noExt(target).endsWith(`/${spec.replace(/^[@~#]\/?/, '')}`)
      if (sure || maybe) {
        found.push({ path, line: Number(line), sure })
        break
      }
    }
    if (found.length >= MAX_IMPORTERS) break
  }
  return found
}

/** Test files named after a file, next to it: date.ts → date.test.ts, __tests__/date.ts, or the
 *  same path under test/ instead of src/. */
function namedTests(files: string[], target: string): string[] {
  const stem = posix.basename(noExt(target))
  const dir = posix.dirname(target)
  const mirrors = ['test', 'tests', '__tests__'].map((t) => posix.dirname(target.replace(/(^|\/)src\//, `$1${t}/`)))
  return files.filter((f) => {
    if (!isTest(f) || f === target) return false
    const name = posix.basename(noExt(f)).replace(/[._-](test|spec)$/, '')
    const d = posix.dirname(f)
    return name === stem && (d === dir || d === `${dir}/__tests__` || mirrors.includes(d))
  })
}

/** The nearest folder (from the test file up to the root) whose package.json has a "test" script. */
function packageOf(repo: RepoRef, file: string, cache: Map<string, string | null>): string | null {
  let dir = posix.dirname(file)
  for (;;) {
    if (!cache.has(dir)) {
      const has = scriptsOf({ ...repo, path: posix.join(repo.path, dir) }).scripts.some((x) => x.name === 'test')
      cache.set(dir, has ? dir : null)
    }
    if (cache.get(dir)) return dir
    if (dir === '.' || dir === '') return null
    dir = posix.dirname(dir)
  }
}

interface TestRun {
  /** Folder to run in, relative to the repository ('.' for the root). */
  dir: string
  runner: string
  args: string[]
}

/** One run per package: its test script with the test files, relative to that package. */
function testRuns(repo: RepoRef, tests: string[]): TestRun[] {
  // the lockfile at the root says which package manager the whole repository uses
  const runner = scriptsOf(repo).runner ?? 'npm'
  const cache = new Map<string, string | null>()
  const groups = new Map<string, string[]>()
  for (const t of tests) {
    const dir = packageOf(repo, t, cache)
    if (!dir) continue
    groups.set(dir, [...(groups.get(dir) ?? []), dir === '.' ? t : posix.relative(dir, t)])
  }
  // npm needs "--" to pass the files on to the script; pnpm, yarn and bun pass them as they are
  return [...groups].map(([dir, files]) => ({
    dir,
    runner,
    args: runner === 'npm' ? ['run', 'test', '--', ...files] : ['run', 'test', ...files],
  }))
}

const shownRun = (r: TestRun) => `${r.dir === '.' ? '' : `cd ${r.dir} && `}${r.runner} ${r.args.join(' ')}`

export async function impactOf(repo: RepoRef, paths: string[]): Promise<Impact> {
  const wanted = [...new Set(paths)].slice(0, 100)
  const code = wanted.filter((p) => CODE.test(p))
  const all = (await run(repo.path, ['ls-files', '--cached', '--others', '--exclude-standard']))
    .split('\n')
    .filter(Boolean)
  const cache = new Map<string, Aliases | null>()
  const files: ImpactFile[] = []
  for (const path of code) files.push({ path, importers: await importersOf(repo, path, cache) })

  const tests = new Set<string>()
  for (const p of code) if (isTest(p)) tests.add(p)
  for (const f of files) {
    for (const t of namedTests(all, f.path)) tests.add(t)
    for (const i of f.importers) if (isTest(i.path)) tests.add(i.path)
  }
  // one step further: tests of the files that import a changed one
  const indirect = new Set<string>()
  const next = [...new Set(files.flatMap((f) => f.importers.filter((i) => !isTest(i.path)).map((i) => i.path)))]
  for (const p of next.slice(0, 40)) {
    for (const t of namedTests(all, p)) if (!tests.has(t)) indirect.add(t)
    for (const i of await importersOf(repo, p, cache)) if (isTest(i.path) && !tests.has(i.path)) indirect.add(i.path)
  }
  const runs = testRuns(repo, [...tests, ...indirect])
  return {
    files,
    tests: [...tests].sort(),
    indirect: [...indirect].sort(),
    command: runs.length
      ? runs.map((r) => shownRun({ ...r, args: r.args.filter((a) => !a.includes('.') || a === '--') })).join('\n')
      : null,
    skipped: wanted.filter((p) => !CODE.test(p)),
  }
}

export function runTests(repo: RepoRef, tests: string[]): Job[] {
  const list = tests.filter((t) => typeof t === 'string' && t && !t.startsWith('-') && !t.split('/').includes('..'))
  if (!list.length) throw new GitError('No tests to run')
  const runs = testRuns(repo, list)
  if (!runs.length) throw new GitError('No package.json with a "test" script holds these tests')
  return runs.map((r) =>
    startJob(repo, r.dir === '.' ? 'test' : `test (${r.dir})`, r.runner, r.args, {
      shown: shownRun(r),
      cwd: posix.join(repo.path, r.dir),
    }),
  )
}
