// Branch tests that have finished, kept on disk: the report, the screenshots Copilot took,
// and how it went, in ~/.git-desk/test-runs/<id>/. Newest 200 are kept.
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TestRun, TestVerdict } from '../shared/types.ts'
import { GitError } from './git.ts'
import { HOME_DIR } from './store.ts'

export const REPORT_START = '=== TEST REPORT ==='
export const REPORT_END = '=== END TEST REPORT ==='

const DIR = join(HOME_DIR, 'test-runs')
const KEEP = 200
const ID = /^[0-9a-f]{12}$/
const FILE = /^[\w.-]+\.(png|jpe?g)$/i

export const newRunId = () => randomBytes(6).toString('hex')

/** Where a run keeps its files; Playwright writes the screenshots there. */
export function runDir(id: string): string {
  if (!ID.test(id)) throw new GitError('Unknown test run')
  const dir = join(DIR, id)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  return dir
}

/** The report at the end of a run's output: the last one, the agent may quote the markers. */
export function reportIn(out: string): string | null {
  const at = out.lastIndexOf(REPORT_START)
  if (at < 0) return null
  const rest = out.slice(at + REPORT_START.length)
  const end = rest.indexOf(REPORT_END)
  return (end < 0 ? rest : rest.slice(0, end)).trim() || null
}

export function verdictOf(report: string | null): TestVerdict {
  if (!report) return 'no report'
  const m = /verdict\W*\s*(passed|failed|could not test)/i.exec(report)
  if (m) return m[1].toLowerCase() as TestVerdict
  return /❌/.test(report) ? 'failed' : /✅/.test(report) ? 'passed' : 'could not test'
}

const count = (report: string | null, mark: string) => (report ? report.split(mark).length - 1 : 0)

/** The problems part of a report, to check first next time. */
export function problemsOf(report: string): string {
  const m = /\*\*Problems\*\*[^\n]*\n?([\s\S]*?)(?=\n- \*\*(Missing|Unasked|Console|Network|Accessibility)\b|$)/i.exec(
    report,
  )
  return (m?.[1] ?? '').trim()
}

function read(id: string): TestRun | null {
  try {
    return JSON.parse(readFileSync(join(DIR, id, 'run.json'), 'utf8')) as TestRun
  } catch {
    return null
  }
}

function write(run: TestRun) {
  writeFileSync(join(runDir(run.id), 'run.json'), JSON.stringify(run, null, 2))
}

/** Saves a run when it ends, from its output. */
export function saveRun(
  o: Omit<TestRun, 'ended' | 'verdict' | 'passed' | 'failed' | 'shots' | 'posted'>,
  out: string,
  stopped: boolean,
): TestRun {
  const dir = runDir(o.id)
  const report = reportIn(out)
  const shots = readdirSync(dir).filter((f) => FILE.test(f))
  const run: TestRun = {
    ...o,
    ended: new Date().toISOString(),
    verdict: stopped ? 'stopped' : verdictOf(report),
    passed: count(report, '✅'),
    failed: count(report, '❌'),
    shots,
    posted: {},
  }
  writeFileSync(join(dir, 'report.md'), report ?? '')
  write(run)
  prune()
  return run
}

function prune() {
  const all = allRuns()
  for (const old of all.slice(KEEP)) rmSync(join(DIR, old.id), { recursive: true, force: true })
}

function allRuns(): TestRun[] {
  if (!existsSync(DIR)) return []
  return readdirSync(DIR)
    .filter((d) => ID.test(d))
    .map(read)
    .filter((r): r is TestRun => r !== null && !!r.ended)
    .sort((a, b) => b.started.localeCompare(a.started))
}

export function runsOf(repoPath: string): TestRun[] {
  return allRuns()
    .filter((r) => r.repoPath === repoPath)
    .slice(0, 30)
}

/** The run before this one on the same branch, to compare with. */
function previousOf(run: TestRun): TestRun | null {
  return (
    allRuns().find((r) => r.repoPath === run.repoPath && r.branch === run.branch && r.started < run.started) ?? null
  )
}

/** The last run on a branch that found problems, with its report. */
export function lastFailed(repoPath: string, branch: string): { run: TestRun; report: string } | null {
  const run = allRuns().find((r) => r.repoPath === repoPath && r.branch === branch)
  if (!run || run.verdict !== 'failed') return null
  return { run, report: reportText(run.id) }
}

function reportText(id: string): string {
  try {
    return readFileSync(join(DIR, id, 'report.md'), 'utf8')
  } catch {
    return ''
  }
}

export function testRun(id: string): { run: TestRun; report: string; previous: TestRun | null } {
  const run = ID.test(id) ? read(id) : null
  if (!run) throw new GitError('That test run is gone')
  return { run, report: reportText(id), previous: previousOf(run) }
}

export function runFile(id: string, name: string): Buffer {
  if (!ID.test(id) || !FILE.test(name)) throw new GitError('Unknown file')
  try {
    return readFileSync(join(DIR, id, name))
  } catch {
    throw new GitError('That screenshot is gone')
  }
}

export function markPosted(id: string, where: 'pull' | 'jira', link: string) {
  const run = read(id)
  if (!run) return
  run.posted = { ...run.posted, [where]: link }
  write(run)
}
