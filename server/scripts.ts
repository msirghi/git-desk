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
  status: j.status,
  code: j.code,
  started: j.started,
  offset: j.offset,
  out: j.out.slice(Math.max(0, from - (j.offset - j.out.length))),
})

export function runScript(repo: RepoRef, name: string): Job {
  const { runner: r, scripts } = scriptsOf(repo)
  if (!r || !scripts.some((s) => s.name === name)) throw new GitError(`There is no script “${name}”`)
  for (const j of jobs.values())
    if (j.repoId === repo.id && j.script === name && j.status === 'running')
      throw new GitError(`${name} is already running`)
  const id = randomBytes(6).toString('hex')
  const child = spawn(r, ['run', name], {
    cwd: repo.path,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', CI: process.env.CI ?? '' },
    detached: process.platform !== 'win32',
    shell: process.platform === 'win32',
  })
  const job: Running = {
    id,
    repoId: repo.id,
    script: name,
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
  add(`$ ${r} run ${name}\n`)
  child.stdout?.on('data', add)
  child.stderr?.on('data', add)
  child.on('error', (e) => {
    add(`\n${e.message}\n`)
    job.status = 'failed'
    job.child = null
  })
  child.on('close', (code, signal) => {
    if (job.status === 'running') job.status = code === 0 ? 'ok' : signal ? 'stopped' : 'failed'
    job.code = code
    job.child = null
    add(`\n${job.status === 'ok' ? 'Done' : job.status === 'stopped' ? 'Stopped' : `Exited with code ${code}`}\n`)
  })
  jobs.set(id, job)
  // keep the last few jobs only
  const all = [...jobs.values()]
  for (const old of all.slice(0, Math.max(0, all.length - 30))) if (old.status !== 'running') jobs.delete(old.id)
  return view(job)
}

export function jobOutput(id: string, from: number) {
  const j = jobs.get(id)
  if (!j) throw new GitError('That run is gone')
  return view(j, from)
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
