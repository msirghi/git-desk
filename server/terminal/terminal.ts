// Terminals in the app: your own shell, started in a repository's folder, shown in the
// browser through a WebSocket.
//
// A shell wants a pseudo-terminal (PTY). Node has none built in, and the release is one
// file with no native modules, so the PTY comes from the system's `script` command:
//   sh -c '{ cat; kill -HUP 0; } | { script … sh -c "<inner>"; kill -HUP 0; }'
//   - `cat` in front: script refuses a socket as its input, Node's pipes are sockets.
//   - <inner> sets the first size, tells us its tty (a private OSC sequence we strip),
//     then becomes your login shell.
//   - resizing is `stty rows … cols …` on that tty: the kernel then sends SIGWINCH to
//     whatever runs in it, as with any terminal app.
//   - `kill -HUP 0` ends the whole group once the shell has gone, and also once our pipe
//     closes: if Reef dies, however it dies, no shell is left behind.
//
// Who may connect is checked in http/server.ts. Here: only a repository the app knows (by id,
// never a path from the browser), at most MAX_TERMINALS, all of them ended with the app.
import { execFile, spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import type { TerminalInfo } from '../../shared/types/index.ts'
import { GitError } from '../git/index.ts'
import type { RepoRef } from '../git/index.ts'
import type { WsConn } from './ws.ts'

const MAX_TERMINALS = 12
/** Output kept for a page that comes back (a reload, another browser tab). */
const SCROLLBACK = 256 * 1024
/** Stop reading the shell while this much waits for a slow page. */
const HIGH_WATER = 1024 * 1024
const TICKET_MS = 30_000
// eslint-disable-next-line no-control-regex -- the escape sequence is the point
const MARK = /\x1b\]7777;([^\x07]*)\x07/

interface Term extends TerminalInfo {
  child: ChildProcess
  tty: string | null
  size: { cols: number; rows: number }
  out: string
  /** Output before the tty mark was seen (it is stripped from what you see). */
  head: string
  clients: Set<WsConn>
  ended: boolean
}

const terms = new Map<string, Term>()
const tickets = new Map<string, { id: string; until: number }>()
const counters = new Map<string, number>()

let supported: boolean | null = null
export function terminalsSupported(): boolean {
  if (supported === null)
    supported =
      (process.platform === 'darwin' || process.platform === 'linux') &&
      spawnSync('sh', ['-c', 'command -v script && command -v stty'], { stdio: 'ignore' }).status === 0
  return supported
}

const info = (t: Term): TerminalInfo => ({ id: t.id, repoId: t.repoId, title: t.title, started: t.started })

export function listTerminals(repoId?: string): TerminalInfo[] {
  return [...terms.values()].filter((t) => !t.ended && (!repoId || t.repoId === repoId)).map(info)
}

function userShell(): string {
  const s = process.env.SHELL
  if (s && s.startsWith('/') && existsSync(s)) return s
  return existsSync('/bin/zsh') ? '/bin/zsh' : '/bin/sh'
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
const clamp = (n: unknown, lo: number, hi: number, dflt: number) => {
  const v = Math.floor(Number(n))
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt
}

/**
 * Variables that belong to how Reef itself was started, not to you: its own, and what
 * a package runner (`pnpm dev`), `node --watch` or Volta add. In a shell they make npm
 * warn about unknown config, make Node try an IPC channel that isn't there, or stop
 * Volta's shims from working.
 */
function launcherOnly(k: string, v: string | undefined): boolean {
  return (
    k.startsWith('GIT_DESK') ||
    /^(npm|pnpm)_/i.test(k) ||
    /^NODE_CHANNEL_/.test(k) ||
    [
      'INIT_CWD',
      'PNPM_SCRIPT_SRC_DIR',
      'NODE',
      'WATCH_REPORT_DEPENDENCIES',
      '_VOLTA_TOOL_RECURSION',
      'FORCE_COLOR',
    ].includes(k) ||
    (k === 'NODE_PATH' && !!v?.includes('node_modules/.pnpm'))
  )
}

/** The shell's environment: yours, with a terminal type, and nothing of Reef's own. */
function shellEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(process.env)) if (!launcherOnly(k, v)) env[k] = v
  // `pnpm run` puts the project's node_modules/.bin (and Volta its tool images) first
  if (env.PATH)
    env.PATH = env.PATH.split(':')
      .filter((p) => !/\/node_modules\/\.bin$|node-gyp-bin$|\/\.volta\/tools\/image\//.test(p))
      .join(':')
  env.TERM = 'xterm-256color'
  env.COLORTERM = 'truecolor'
  env.TERM_PROGRAM = 'git-desk'
  // started at login (autostart), the app may have no locale: the shell would mangle UTF-8
  if (!env.LANG && !env.LC_ALL && !env.LC_CTYPE) env.LANG = 'en_US.UTF-8'
  return env
}

/** Programs a new terminal may start with, by name: nothing else is typed into a shell for you. */
const STARTERS: Record<string, string> = { copilot: 'copilot' }

export function openTerminal(repo: RepoRef, cols?: unknown, rows?: unknown, run?: unknown): TerminalInfo {
  if (!terminalsSupported()) throw new GitError('Terminals need macOS or Linux with the script command')
  if (listTerminals().length >= MAX_TERMINALS) throw new GitError(`At most ${MAX_TERMINALS} terminals: close one first`)
  const size = { cols: clamp(cols, 10, 500, 100), rows: clamp(rows, 4, 300, 30) }
  const shell = userShell()
  const inner =
    `stty rows ${size.rows} cols ${size.cols} 2>/dev/null; ` +
    `printf '\\033]7777;%s\\007' "$(tty)"; exec ${quote(shell)} -l`
  const wrapper =
    process.platform === 'darwin'
      ? '{ cat; kill -HUP 0; } | { script -q /dev/null /bin/sh -c "$0"; kill -HUP 0; }'
      : '{ cat; kill -HUP 0; } | { SHELL=/bin/sh script -qfec "$0" /dev/null; kill -HUP 0; }'
  const child = spawn('/bin/sh', ['-c', wrapper, inner], {
    cwd: repo.path,
    env: shellEnv(),
    detached: true, // its own process group: ending it ends cat, script and the shell
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const n = (counters.get(repo.id) ?? 0) + 1
  counters.set(repo.id, n)
  const t: Term = {
    id: randomBytes(8).toString('hex'),
    repoId: repo.id,
    title: n === 1 ? basename(shell) : `${basename(shell)} ${n}`,
    started: new Date().toISOString(),
    child,
    tty: null,
    size,
    out: '',
    head: '',
    clients: new Set(),
    ended: false,
  }
  terms.set(t.id, t)
  // typed ahead: the shell reads it once it is ready, as if you had typed it
  const start = typeof run === 'string' ? STARTERS[run] : undefined
  if (start) child.stdin?.write(`${start}\r`)

  const decoder = new StringDecoder('utf8')
  const emit = (text: string) => {
    if (!text) return
    t.out += text
    if (t.out.length > SCROLLBACK) t.out = t.out.slice(-SCROLLBACK)
    const msg = JSON.stringify({ t: 'o', d: text })
    for (const c of t.clients) c.send(msg)
    if ([...t.clients].some((c) => c.pending() > HIGH_WATER)) child.stdout?.pause()
  }
  const onData = (d: Buffer) => {
    let text = decoder.write(d)
    if (t.tty === null) {
      t.head += text
      const m = MARK.exec(t.head)
      if (!m && t.head.length < 8192) return
      t.tty = m?.[1].trim() ?? ''
      text = m ? t.head.replace(MARK, '') : t.head
      t.head = ''
      if (t.tty) resize(t, t.size.cols, t.size.rows, true)
    }
    emit(text)
  }
  child.stdout?.on('data', onData)
  child.stderr?.on('data', onData)
  child.stdin?.on('error', () => {})
  child.on('error', (e) => emit(`\r\n${e.message}\r\n`))
  child.on('close', () => end(t))
  return info(t)
}

function end(t: Term) {
  if (t.ended) return
  t.ended = true
  terms.delete(t.id)
  for (const c of t.clients) {
    c.send(JSON.stringify({ t: 'exit' }))
    c.close()
  }
  t.clients.clear()
}

function resize(t: Term, cols: unknown, rows: unknown, force = false) {
  const size = { cols: clamp(cols, 10, 500, t.size.cols), rows: clamp(rows, 4, 300, t.size.rows) }
  if (!force && size.cols === t.size.cols && size.rows === t.size.rows) return
  t.size = size
  if (!t.tty || !/^\/dev\/[\w/.-]+$/.test(t.tty)) return
  const flag = process.platform === 'darwin' ? '-f' : '-F'
  execFile('stty', [flag, t.tty, 'rows', String(size.rows), 'cols', String(size.cols)], () => {})
}

export function closeTerminal(id: string) {
  const t = terms.get(id)
  if (!t) return
  kill(t)
}

function kill(t: Term) {
  const pid = t.child.pid
  if (!pid) return end(t)
  try {
    process.kill(-pid, 'SIGHUP')
  } catch {
    /* already gone */
  }
  setTimeout(() => {
    try {
      if (!t.ended) process.kill(-pid, 'SIGKILL')
    } catch {
      /* gone */
    }
  }, 2000).unref()
}

/** A one-time pass to connect to one terminal, given out to a request that passed every check. */
export function terminalTicket(id: string): string {
  if (!terms.has(id)) throw new GitError('This terminal has ended')
  const now = Date.now()
  for (const [k, v] of tickets) if (v.until < now) tickets.delete(k)
  const ticket = randomBytes(24).toString('base64url')
  tickets.set(ticket, { id, until: now + TICKET_MS })
  return ticket
}

/** The terminal a ticket is for, once: the ticket is spent either way. */
export function redeemTicket(ticket: string | null): string | null {
  if (!ticket) return null
  const v = tickets.get(ticket)
  tickets.delete(ticket)
  return v && v.until >= Date.now() && terms.has(v.id) ? v.id : null
}

export function attachTerminal(id: string, conn: WsConn) {
  const t = terms.get(id)
  if (!t) return conn.close(1011)
  t.clients.add(conn)
  // what happened so far, so a reload shows the same screen
  conn.send(JSON.stringify({ t: 'o', d: t.out, replay: true }))
  conn.onMessage = (text) => {
    let m: unknown
    try {
      m = JSON.parse(text)
    } catch {
      return
    }
    if (!m || typeof m !== 'object') return
    const msg = m as { t?: unknown; d?: unknown; cols?: unknown; rows?: unknown }
    if (msg.t === 'i' && typeof msg.d === 'string') t.child.stdin?.write(msg.d)
    else if (msg.t === 'r') resize(t, msg.cols, msg.rows)
  }
  conn.onDrain = () => {
    if ([...t.clients].every((c) => c.pending() <= HIGH_WATER)) t.child.stdout?.resume()
  }
  conn.onClose = () => {
    t.clients.delete(conn)
    conn.onDrain()
  }
}

/** Ends every terminal: the app is quitting. */
export function closeAllTerminals() {
  for (const t of terms.values()) {
    try {
      if (t.child.pid) process.kill(-t.child.pid, 'SIGHUP')
    } catch {
      /* gone */
    }
  }
}
process.on('exit', closeAllTerminals)
