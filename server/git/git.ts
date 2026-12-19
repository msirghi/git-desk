// Thin wrapper over the git CLI: no shell, no prompts, and parsers for its output.
import { execFile, execFileSync, type ExecFileException } from 'node:child_process'
import { createHash } from 'node:crypto'
import { devNull } from 'node:os'
import type { Commit, DiffLine, FileChange, FileStatus, Hunk } from '../../shared/types/index.ts'
import { noCwdLookup, programPath } from '../platform/index.ts'
import { guardEnv } from './trust.ts'

export class GitError extends Error {
  exitCode?: number

  constructor(message: string, exitCode?: number) {
    super(message)
    this.exitCode = exitCode
  }
}

/** Adds settings for every git call through the environment, after any already there. */
export function withGitConfig(env: NodeJS.ProcessEnv, pairs: [string, string][]): NodeJS.ProcessEnv {
  const out = { ...env }
  let n = Number(env.GIT_CONFIG_COUNT) || 0
  for (const [key, value] of pairs) {
    out[`GIT_CONFIG_KEY_${n}`] = key
    out[`GIT_CONFIG_VALUE_${n++}`] = value
  }
  out.GIT_CONFIG_COUNT = String(n)
  return out
}

export const GIT_ENV = withGitConfig(
  {
    ...noCwdLookup(process.env),
    // Never wait for a password prompt in a server: fail instead.
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
    LC_ALL: 'C',
  },
  // A repository's own .git/config may name a program as its fsmonitor: Reef never starts one.
  [['core.fsmonitor', 'false']],
)
/** The environment in `cwd`: a repository you have not acted on gets its programs switched off (trust.ts). */
const envIn = (cwd: string) => withGitConfig(GIT_ENV, guardEnv(cwd))

/**
 * For what Reef does by itself, in the background (fetch, snapshots): no hooks. A hook
 * is a repository's own program, and should run only when you act on the repository.
 */
export const NO_HOOKS = ['-c', `core.hooksPath=${devNull}`]

const FRIENDLY: [RegExp, string][] = [
  [
    /Not possible to fast-forward|have diverged/i,
    'Can’t pull: this branch and the remote both have new commits. Merge or rebase in the terminal.',
  ],
  [
    /\[rejected\].*\(fetch first\)|non-fast-forward/i,
    'Push rejected: the remote has commits you don’t have yet. Pull first.',
  ],
  [
    /would be overwritten by (checkout|merge)/i,
    'Your uncommitted changes would be overwritten. Commit or stash them first.',
  ],
  [/already exists/i, 'A branch with this name already exists.'],
  [
    /could not read Username|Authentication failed|Permission denied \(publickey\)/i,
    'Git could not sign in to the remote. Check that it works in the terminal.',
  ],
  [
    /Could not resolve host|Connection timed out|unable to access/i,
    'Can’t reach the remote. Check the network or VPN.',
  ],
]

/** Turn git's stderr into one short sentence: known cases get a plain explanation. */
function explain(stderr: string): string {
  for (const [re, text] of FRIENDLY) if (re.test(stderr)) return text
  return stderr
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('hint:'))
    .slice(-2)
    .join(' ')
    .replace(/^(fatal|error): /, '')
}

const NO_GIT = 'Git is not installed or not on the PATH'

/** The error for a failed git call: a missing git said plainly, else git's own words. */
function failure(err: ExecFileException, stderr: string, args: string[]): GitError {
  if (err.code === 'ENOENT') return new GitError(NO_GIT)
  return new GitError(
    explain(stderr || err.message) || `git ${args[0]} failed`,
    typeof err.code === 'number' ? err.code : undefined,
  )
}

/** The git program: its full path on Windows, never a git.exe in the repository's folder. */
export const gitProgram = () => programPath('git')

export function git(
  cwd: string,
  args: string[],
  timeoutMs = 20_000,
  env?: Record<string, string>,
  input?: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      gitProgram(),
      args,
      { cwd, env: { ...envIn(cwd), ...env }, timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 },
      (err, stdout, stderr) => (err ? reject(failure(err, stderr, args)) : resolve(stdout)),
    )
    if (input !== undefined) {
      child.stdin?.on('error', () => {}) // execFile reports the command failure
      child.stdin?.end(input)
    }
  })
}

/** git() for binary output (a file's bytes at a commit). */
export function gitBytes(cwd: string, args: string[], timeoutMs = 30_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(
      gitProgram(),
      args,
      { cwd, env: envIn(cwd), timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, encoding: 'buffer' },
      (err, stdout, stderr) => (err ? reject(failure(err, stderr.toString(), args)) : resolve(stdout)),
    )
  })
}

export interface GitRun {
  /** The exit code; null when git was stopped (a timeout) or could not start. */
  code: number | null
  /** What git printed, also when it failed or was stopped. */
  stdout: string
}

/**
 * git() for a command whose exit code is part of the answer (grep: 1 = nothing found;
 * merge-tree: 1 = conflicts) or whose output so far is still worth having after a timeout.
 * Never rejects. Same program and environment as git(): every git call goes through here.
 */
export function gitRun(
  cwd: string,
  args: string[],
  opts: { timeoutMs?: number; maxBuffer?: number } = {},
): Promise<GitRun> {
  return new Promise((resolve) => {
    execFile(
      gitProgram(),
      args,
      { cwd, env: envIn(cwd), timeout: opts.timeoutMs ?? 20_000, maxBuffer: opts.maxBuffer ?? 64 * 1024 * 1024 },
      (err, stdout) =>
        resolve({ code: err ? (typeof err.code === 'number' ? err.code : null) : 0, stdout: stdout ?? '' }),
    )
  })
}

/** A short git read that must answer at once (a remote's URL); null when it fails. */
export function gitSync(cwd: string, args: string[]): string | null {
  try {
    return execFileSync(gitProgram(), args, {
      cwd,
      env: envIn(cwd),
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    return null
  }
}

/** Only the explicitly expected exit codes mean absence; operational failures still propagate. */
export async function gitOptional(cwd: string, args: string[], absent: number[]): Promise<string | null> {
  try {
    return await git(cwd, args)
  } catch (error) {
    if (error instanceof GitError && error.exitCode !== undefined && absent.includes(error.exitCode)) return null
    throw error
  }
}

/** Like git(), but resolves to null instead of throwing. */
export async function gitMaybe(cwd: string, args: string[]): Promise<string | null> {
  try {
    return await git(cwd, args)
  } catch {
    return null
  }
}

export interface Status {
  branch: string
  detached: boolean
  upstream: string | null
  ahead: number
  behind: number
  changed: number
}

/** `git status --porcelain=v2 --branch -z` */
export function parseStatus(out: string): Status {
  const s: Status = { branch: '', detached: false, upstream: null, ahead: 0, behind: 0, changed: 0 }
  let oid = ''
  const entries = out.split('\0')
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]
    if (e.startsWith('# branch.oid ')) oid = e.slice(13)
    else if (e.startsWith('# branch.head ')) s.branch = e.slice(14)
    else if (e.startsWith('# branch.upstream ')) s.upstream = e.slice(18)
    else if (e.startsWith('# branch.ab ')) {
      const m = /\+(\d+) -(\d+)/.exec(e)
      s.ahead = Number(m?.[1] ?? 0)
      s.behind = Number(m?.[2] ?? 0)
    } else if (e.startsWith('1 ') || e.startsWith('u ') || e.startsWith('? ')) s.changed++
    else if (e.startsWith('2 ')) {
      s.changed++
      i++ // rename entries carry the old path as the next field
    }
  }
  if (s.branch === '(detached)') {
    s.detached = true
    s.branch = oid.slice(0, 7)
  }
  return s
}

const MAX_LINES_PER_FILE = 2000

/** Git quotes unusual paths using C escapes and octal UTF-8 bytes. */
function diffPath(value: string): string {
  if (!value.startsWith('"')) return value.replace(/\t$/, '')
  const quoted = /^"((?:[^"\\]|\\.)*)"/.exec(value)
  if (!quoted) return value
  const bytes: number[] = []
  const escapes: Record<string, number> = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13, '"': 34, '\\': 92 }
  for (const part of quoted[1].matchAll(/\\([0-7]{3}|.)|([^\\]+)/g)) {
    if (part[2]) bytes.push(...Buffer.from(part[2]))
    else bytes.push(part[1].length === 3 ? parseInt(part[1], 8) : escapes[part[1]])
  }
  return Buffer.from(bytes).toString('utf8')
}

function headerPath(head: string): string {
  const quoted = /^(?:"(?:[^"\\]|\\.)*"|a\/.*?) ("b\/.*"|b\/.*)$/.exec(head)
  if (!quoted) return head
  // For unquoted mode-only/binary paths, prefer the separator that repeats the same path.
  for (const match of head.matchAll(/ b\//g)) {
    const left = head.slice(2, match.index)
    const right = head.slice(match.index + 3)
    if (left === right) return right
  }
  return diffPath(quoted[1]).slice(2)
}

/** An exact file name, never a Git wildcard or pathspec magic. */
export const literalPath = (path: string) => `:(literal)${path}`

/** `git diff HEAD` (unified, no colour) → one FileChange per file. */
export function parseDiff(out: string): FileChange[] {
  const files: FileChange[] = []
  const chunks = out.split(/^diff --git /m).slice(1)
  for (const chunk of chunks) {
    const lines = chunk.split('\n')
    const head = lines[0]
    let path = headerPath(head)
    let oldPath: string | undefined
    let status: FileStatus = 'modified'
    let binary = false
    let i = 1
    for (; i < lines.length && !lines[i].startsWith('@@'); i++) {
      const l = lines[i]
      if (l.startsWith('new file')) status = 'added'
      else if (l.startsWith('deleted file')) status = 'deleted'
      else if (l.startsWith('rename from ')) oldPath = diffPath(l.slice(12))
      else if (l.startsWith('rename to ')) {
        path = diffPath(l.slice(10))
        status = 'renamed'
      } else if (l.startsWith('Binary files') || l === 'GIT binary patch') binary = true
      else if (l.startsWith('+++ ') && l !== '+++ /dev/null') path = diffPath(l.slice(4)).slice(2)
      else if (l.startsWith('--- ') && status === 'deleted') path = diffPath(l.slice(4)).slice(2)
    }
    const { hunks, additions, deletions, truncated } = parseHunks(lines.slice(i))
    files.push({
      path,
      oldPath,
      status,
      additions,
      deletions,
      hunks,
      binary,
      truncated,
      key: fingerprint(chunk),
      reviewed: false,
    })
  }
  return files
}

function parseHunks(lines: string[]) {
  const hunks: Hunk[] = []
  let additions = 0
  let deletions = 0
  let count = 0
  let truncated = false
  let cur: Hunk | null = null
  let oldNo = 0
  let newNo = 0
  for (const raw of lines) {
    if (raw.startsWith('@@')) {
      const m = /@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(raw)
      oldNo = Number(m?.[1] ?? 0)
      newNo = Number(m?.[2] ?? 0)
      cur = { header: raw, lines: [] }
      hunks.push(cur)
      continue
    }
    if (!cur || raw.startsWith('\\')) continue
    const sign = raw[0]
    if (sign !== '+' && sign !== '-' && sign !== ' ') continue
    if (sign === '+') additions++
    if (sign === '-') deletions++
    if (count >= MAX_LINES_PER_FILE) {
      truncated = true
      continue
    }
    count++
    const text = raw.slice(1)
    let line: DiffLine
    if (sign === '+') line = { type: 'add', newNo: newNo++, text }
    else if (sign === '-') line = { type: 'del', oldNo: oldNo++, text }
    else line = { type: 'ctx', oldNo: oldNo++, newNo: newNo++, text }
    cur.lines.push(line)
  }
  return { hunks, additions, deletions, truncated }
}

export function fingerprint(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 16)
}

const FIELD = '\x1f'
const RECORD = '\x1e'
export const LOG_FORMAT = `--format=%H${FIELD}%s${FIELD}%an${FIELD}%cI${FIELD}%D${FIELD}%P${RECORD}`

/** Output of `git log` with LOG_FORMAT. */
export function parseLog(out: string): Commit[] {
  return out
    .split(RECORD)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => {
      const [hash, message, author, date, refs, parents] = r.split(FIELD)
      return {
        hash,
        parents: (parents ?? '').split(' ').filter(Boolean),
        message,
        author,
        date,
        refs: (refs ?? '')
          .split(', ')
          .map((x) => x.replace(/^HEAD -> /, 'HEAD, ').replace(/^tag: /, ''))
          .flatMap((x) => x.split(', '))
          .filter((x) => x && x !== 'origin/HEAD'),
      }
    })
}
