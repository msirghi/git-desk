// Starting a program by name, with its arguments kept apart, on every system.
//
// On macOS and Linux that is plain spawn/execFile: no shell, each argument as it is.
// Windows is the hard case. npm, pnpm, npx, copilot… are .cmd scripts there, and Node
// starts a .cmd only through cmd.exe, which reads the whole line again: `&`, `|`, `"`
// or a line break in an argument (a task for Copilot, a script's name from package.json)
// would end the command and start another. So, on Windows:
//   1. the program is looked up on PATH ourselves (never in the current folder, where a
//      repository could put its own npm.cmd);
//   2. a real .exe starts directly: Node quotes its arguments properly;
//   3. a .cmd written by npm or pnpm (a "shim" that only runs `node <script>.js %*`)
//      is skipped: its script is started with Node directly, so no cmd.exe at all;
//   4. any other .cmd/.bat goes through cmd.exe with every argument quoted and every
//      special character escaped (as cross-spawn does); line breaks become spaces, since
//      cmd.exe cannot pass them on at all.
import {
  execFile,
  spawn,
  type ChildProcess,
  type ExecFileException,
  type ExecFileOptions,
  type SpawnOptions,
} from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { win32 } from 'node:path'

/** Characters cmd.exe treats specially; each gets a ^ in front. */
const META = /([()\][%!^"`<>&|;, *?])/g

/** One argument, quoted for cmd.exe. A .cmd's own `%*` reads it again: escape twice then. */
export function quoteForCmd(arg: string, twice: boolean): string {
  let a = arg.replace(/\r?\n|\r/g, ' ')
  // backslashes before a quote, and at the end, are doubled; the quote itself is escaped
  a = a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')
  a = `"${a}"`.replace(META, '^$1')
  return twice ? a.replace(META, '^$1') : a
}

const isFile = (p: string) => {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

/** Where Windows would find `cmd` on PATH (with PATHEXT), never looking in the current folder. */
export function findOnPath(
  cmd: string,
  env: NodeJS.ProcessEnv,
  exists: (p: string) => boolean = isFile,
): string | null {
  const exts = (env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD')
    .split(';')
    .filter(Boolean)
    .map((e) => e.toLowerCase()) // Windows does not mind the case; this way names read as usual
  const names = win32.extname(cmd) ? [cmd, ...exts.map((e) => cmd + e)] : exts.map((e) => cmd + e)
  if (/[\\/]/.test(cmd) || win32.isAbsolute(cmd)) return names.find(exists) ?? null
  const path = env.PATH ?? env.Path ?? ''
  for (const dir of path.split(';').filter(Boolean))
    for (const n of names) {
      const full = win32.join(dir.replace(/^"|"$/g, ''), n)
      if (exists(full)) return full
    }
  return null
}

/** The script an npm or pnpm shim runs (`"%dp0%\…\cli.js" %*`), or null for any other .cmd. */
export function shimScript(shim: string, text: string): string | null {
  const m = /"%~?dp0%?\\([^"%]+?\.[cm]?js)"/i.exec(text)
  return m ? win32.join(win32.dirname(shim), m[1]) : null
}

interface Launch {
  file: string
  args: string[]
  verbatim: boolean
}

/** How to start `cmd args` on Windows without cmd.exe reading the arguments as commands. */
export function windowsLaunch(
  cmd: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  io: { exists?: (p: string) => boolean; read?: (p: string) => string; node?: string } = {},
): Launch {
  const exists = io.exists ?? isFile
  const read = io.read ?? ((p: string) => readFileSync(p, 'utf8'))
  const found = findOnPath(cmd, env, exists)
  // not found: let spawn fail with its usual ENOENT
  if (!found) return { file: cmd, args, verbatim: false }
  const ext = win32.extname(found).toLowerCase()
  if (ext !== '.cmd' && ext !== '.bat') return { file: found, args, verbatim: false }
  let script: string | null = null
  try {
    script = shimScript(found, read(found))
  } catch {
    /* unreadable: treat as any other .cmd */
  }
  if (script && exists(script)) {
    const local = win32.join(win32.dirname(found), 'node.exe')
    return { file: exists(local) ? local : (io.node ?? process.execPath), args: [script, ...args], verbatim: false }
  }
  const line = [found.replace(META, '^$1'), ...args.map((a) => quoteForCmd(a, true))].join(' ')
  return { file: env.ComSpec ?? 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`], verbatim: true }
}

function prepare(cmd: string, args: string[], env: NodeJS.ProcessEnv | undefined) {
  if (process.platform !== 'win32') return { file: cmd, args, extra: {} }
  const l = windowsLaunch(cmd, args, env ?? process.env)
  return { file: l.file, args: l.args, extra: { windowsVerbatimArguments: l.verbatim } }
}

/** spawn() that never lets a shell read the arguments. */
export function spawnCommand(cmd: string, args: string[], options: SpawnOptions = {}): ChildProcess {
  const p = prepare(cmd, args, options.env)
  return spawn(p.file, p.args, { ...options, ...p.extra, shell: false })
}

/** execFile() that never lets a shell read the arguments. */
export function execCommand(
  cmd: string,
  args: string[],
  options: ExecFileOptions,
  done: (err: ExecFileException | null, stdout: string, stderr: string) => void,
): ChildProcess {
  const p = prepare(cmd, args, options.env)
  return execFile(p.file, p.args, { ...options, ...p.extra, shell: false }, (err, out, errOut) =>
    done(err, String(out), String(errOut)),
  )
}

/** Ends a process and everything it started. */
export function killTree(child: ChildProcess) {
  if (!child.pid) return
  if (process.platform === 'win32') {
    // the group signal below does not exist on Windows
    execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {})
    return
  }
  try {
    process.kill(-child.pid, 'SIGTERM') // started detached: its own process group
  } catch {
    child.kill('SIGTERM')
  }
}
