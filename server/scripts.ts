// The project's own scripts (package.json): run test, lint or typecheck from the app and
// watch the output. One job per run, kept in memory; the output is read in pieces.
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Job, ProjectScripts } from '../shared/types.ts'
import { GitError } from './git.ts'
import type { RepoRef } from './repos.ts'

const MAX_OUT = 512 * 1024

function runner(dir: string): string {
  if (existsSync(join(dir, 'pnpm-lock.yaml'))) return 'pnpm'
  if (existsSync(join(dir, 'yarn.lock'))) return 'yarn'
  if (existsSync(join(dir, 'bun.lockb')) || existsSync(join(dir, 'bun.lock'))) return 'bun'
  return 'npm'
}

export function scriptsOf(repo: RepoRef): ProjectScripts {
  const file = join(repo.path, 'package.json')
  if (!existsSync(file)) return { runner: null, scripts: [] }
  try {
    const pkg = JSON.parse(readFileSync(file, 'utf8')) as { scripts?: Record<string, string> }
    const scripts = Object.entries(pkg.scripts ?? {})
      .filter(([, cmd]) => typeof cmd === 'string')
      .map(([name, command]) => ({ name, command }))
    return { runner: runner(repo.path), scripts }
  } catch {
    throw new GitError('package.json could not be read')
  }
}

interface Running extends Job {
  child: ChildProcess | null
}

const jobs = new Map<string, Running>()

const view = (j: Running, from = 0): Job & { out: string } => ({
  id: j.id,
  repoId: j.repoId,
  script: j.script,
  kind: j.kind,
  prompt: j.prompt,
  test: j.test,
  testRun: j.testRun,
  next: j.next,
  ended: j.ended,
  status: j.status,
  code: j.code,
  started: j.started,
  offset: j.offset,
  out: j.out.slice(Math.max(0, from - (j.offset - j.out.length))),
})

export function runScript(repo: RepoRef, name: string): Job {
  const { runner: r, scripts } = scriptsOf(repo)
  if (!r || !scripts.some((s) => s.name === name)) throw new GitError(`There is no script “${name}”`)
  return startJob(repo, name, r, ['run', name], { shown: `${r} run ${name}` })
}

interface StartOptions {
  /** The command line as shown at the top of the output. */
  shown: string
  /** Something to keep with the run, e.g. the task given to an agent. */
  prompt?: string
  kind?: Job['kind']
  /** A Copilot run that tests the branch. */
  test?: boolean
  testRun?: string
  /** Where to run it, when not the repository's root. */
  cwd?: string
  /** More environment variables for the command. */
  env?: Record<string, string>
  /** Runs when the process ends, before the job counts as finished. */
  onDone?: () => Promise<void>
}

/** Starts a command in the repository and keeps its output as a job. */
export function startJob(repo: RepoRef, name: string, cmd: string, args: string[], o: StartOptions): Job {
  for (const j of jobs.values())
    if (j.repoId === repo.id && j.script === name && j.status === 'running')
      throw new GitError(`${name} is already running`)
  const id = randomBytes(6).toString('hex')
  const child = spawn(cmd, args, {
    cwd: o.cwd ?? repo.path,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', CI: process.env.CI ?? '', ...o.env },
    detached: process.platform !== 'win32',
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const job: Running = {
    id,
    repoId: repo.id,
    script: name,
    kind: o.kind ?? 'script',
    prompt: o.prompt,
    test: o.test,
    testRun: o.testRun,
    status: 'running',
    code: null,
    started: new Date().toISOString(),
    offset: 0,
    out: '',
    child,
  }
  const add = (d: Buffer | string) => {
    const text = String(d)
    job.out += text
    job.offset += text.length
    if (job.out.length > MAX_OUT) job.out = job.out.slice(-MAX_OUT)
  }
  add(`$ ${o.shown}\n`)
  child.stdout?.on('data', add)
  child.stderr?.on('data', add)
  child.on('error', (e) => {
    add(
      `\n${(e as NodeJS.ErrnoException).code === 'ENOENT' ? `${cmd} is not installed or not on the PATH` : e.message}\n`,
    )
    job.status = 'failed'
    job.child = null
  })
  child.on('close', (code, signal) => {
    const status: Job['status'] =
      job.status === 'running' ? (code === 0 ? 'ok' : signal ? 'stopped' : 'failed') : job.status
    job.code = code
    job.child = null
    add(`\n${status === 'ok' ? 'Done' : status === 'stopped' ? 'Stopped' : `Exited with code ${code}`}\n`)
    const done = o.onDone
      ? o.onDone().catch((e: unknown) => add(`${e instanceof Error ? e.message : String(e)}\n`))
      : null
    void Promise.resolve(done).then(() => {
      job.status = status
      job.ended = new Date().toISOString()
    })
  })
  jobs.set(id, job)
  // keep the last few jobs only
  const all = [...jobs.values()]
  for (const old of all.slice(0, Math.max(0, all.length - 30))) if (old.status !== 'running') jobs.delete(old.id)
  return view(job)
}

/** Points a finished run at the one that follows it (fix, then test again). */
export function setNext(id: string, next: string) {
  const j = jobs.get(id)
  if (j) j.next = next
}

export function jobOutput(id: string, from: number) {
  const j = jobs.get(id)
  if (!j) throw new GitError('That run is gone')
  return view(j, from)
}

/** Every agent run, in every repository (newest first). */
export function agentJobs(): Job[] {
  return [...jobs.values()]
    .filter((j) => j.kind === 'copilot')
    .map((j) => ({ ...view(j), out: '' }))
    .reverse()
}

export function jobsOf(repo: RepoRef): Job[] {
  return [...jobs.values()].filter((j) => j.repoId === repo.id).map((j) => ({ ...view(j), out: '' }))
}

export function stopJob(id: string) {
  const j = jobs.get(id)
  if (!j?.child?.pid) return
  j.status = 'stopped'
  try {
    // the whole process group: the package manager and what it started
    process.kill(process.platform === 'win32' ? j.child.pid : -j.child.pid, 'SIGTERM')
  } catch {
    j.child.kill('SIGTERM')
  }
}

/** Waits for a job to finish (for the check before a push). */
export async function waitJob(id: string, timeoutMs = 15 * 60_000): Promise<Job> {
  const until = Date.now() + timeoutMs
  for (;;) {
    const j = jobs.get(id)
    if (!j) throw new GitError('The check disappeared')
    if (j.status !== 'running') return view(j)
    if (Date.now() > until) {
      stopJob(id)
      throw new GitError(`${j.script} took too long: stopped`)
    }
    await new Promise((r) => setTimeout(r, 300))
  }
}
