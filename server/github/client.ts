// GitHub CLI transport, request identity and wire-format diff conversion.
import { spawn } from 'node:child_process'
import { noCwdLookup, programPath } from '../platform/index.ts'

export class GhError extends Error {}

/** gh's environment: never a prompt, a pager or colour. */
const ghEnv = () => ({
  ...noCwdLookup(process.env),
  GH_PROMPT_DISABLED: '1',
  NO_COLOR: '1',
  GH_NO_UPDATE_NOTIFIER: '1',
  GH_PAGER: '',
})

const SIGN_IN = 'Pull requests need the GitHub CLI: install gh, then run “gh auth login” in a terminal.'

export function gh(
  args: string[],
  opts: {
    input?: string
    cwd?: string
    timeoutMs?: number
    /** resolve with stdout even on failure (GraphQL partial data) */ partial?: boolean
  } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(programPath('gh'), args, {
      cwd: opts.cwd,
      env: ghEnv(),
    })
    let out = ''
    let err = ''
    const timer = setTimeout(() => child.kill(), opts.timeoutMs ?? 30_000)
    child.stdout.on('data', (d: Buffer) => (out += d))
    child.stderr.on('data', (d: Buffer) => (err += d))
    child.on('error', (e: NodeJS.ErrnoException) => {
      clearTimeout(timer)
      reject(new GhError(e.code === 'ENOENT' ? SIGN_IN : e.message))
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0 || (opts.partial && out.trim().startsWith('{'))) return resolve(out)
      if (/auth login|not logged|authentication/i.test(err)) return reject(new GhError(SIGN_IN))
      const message = /"message":\s*"([^"]+)"/.exec(err + out)?.[1] ?? err.trim().split('\n').pop() ?? 'gh failed'
      reject(new GhError(message))
    })
    if (opts.input !== undefined) child.stdin.end(opts.input)
    else child.stdin.end()
  })
}

/** gh for binary output (raw file contents). */
export function ghBytes(args: string[], timeoutMs = 60_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(programPath('gh'), args, {
      env: ghEnv(),
    })
    const chunks: Buffer[] = []
    let err = ''
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.stdout.on('data', (d: Buffer) => chunks.push(d))
    child.stderr.on('data', (d: Buffer) => (err += d))
    child.on('error', (e: NodeJS.ErrnoException) => {
      clearTimeout(timer)
      reject(new GhError(e.code === 'ENOENT' ? SIGN_IN : e.message))
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve(Buffer.concat(chunks))
      else reject(new GhError(err.trim().split('\n').pop() || 'gh failed'))
    })
    child.stdin.end()
  })
}

export const withHost = (host: string, args: string[]) => (host === 'github.com' ? args : [...args, '--hostname', host])

export interface PullRef {
  host: string
  repo: string
  number: number
}

const SLUG = /^[\w.-]+\/[\w.-]+$/
const HOST = /^[\w.-]+$/

export function pullRef(host: unknown, repo: unknown, number: unknown): PullRef {
  const n = Number(number)
  if (typeof host !== 'string' || !HOST.test(host)) throw new GhError('Bad host')
  if (typeof repo !== 'string' || !SLUG.test(repo)) throw new GhError('Bad repository')
  if (!Number.isInteger(n) || n < 1) throw new GhError('Bad pull request number')
  return { host, repo, number: n }
}

export const scope = (p: PullRef) => `pr:${p.host}/${p.repo.toLowerCase()}#${p.number}`

export interface RawFile {
  filename: string
  previous_filename?: string
  status: string
  additions: number
  deletions: number
  patch?: string
}

/** GitHub gives one patch per file; rebuild a git diff so the normal parser reads it. */
export function filesToDiff(files: RawFile[]): string {
  return files
    .map((f) => {
      const from = f.previous_filename ?? f.filename
      const head = [`diff --git a/${from} b/${f.filename}`]
      if (f.status === 'added') head.push('new file mode 100644')
      if (f.status === 'removed') head.push('deleted file mode 100644')
      if (f.previous_filename) head.push(`rename from ${from}`, `rename to ${f.filename}`)
      if (!f.patch && f.additions + f.deletions === 0 && f.status !== 'renamed')
        head.push(`Binary files a/${from} and b/${f.filename} differ`)
      if (f.patch) head.push(`--- a/${from}`, `+++ b/${f.filename}`, f.patch)
      return head.join('\n')
    })
    .join('\n')
}
