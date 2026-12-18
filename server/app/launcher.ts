// How the system starts Reef without a terminal: the `reef` command next to `git-desk`,
// and a reef://start link that any page (the "Reef is not running" one) can open.
//   macOS    a small Reef.app in ~/.git-desk that handles reef:// (and starts Reef when
//            opened from Spotlight or Finder)
//   Linux    a .desktop file that handles x-scheme-handler/reef
//   Windows  a reef key under HKCU\Software\Classes that runs ~/.git-desk/launch.vbs
// Only the installed release sets these up; running from the source folder never does.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { HOME_DIR, writeFileAtomic } from '../storage/index.ts'

const run = promisify(execFile)

export const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** One argument for sh, in double quotes. */
export const sh = (s: string) => `"${s.replace(/(["\\$`])/g, '\\$1')}"`
const vbs = (s: string) => `"${s.replace(/"/g, '""')}"`
const applescript = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/** The program and environment that start this Reef in the background. */
export function launchCommand(port: number, open = false) {
  const args = [process.execPath, realpathSync(process.argv[1]), '--port', String(port)]
  if (!open) args.push('--no-open')
  const env: Record<string, string> = { PATH: process.env.PATH ?? '/usr/bin:/bin' }
  if (process.env.GIT_DESK_HOME) env.GIT_DESK_HOME = process.env.GIT_DESK_HOME
  return { args, env }
}

/** A Windows script that starts Reef with no console window. */
export function windowsLauncher(port: number): string {
  const { args, env } = launchCommand(port)
  const line = args.map((a) => `"${a}"`).join(' ')
  return [
    'Set shell = CreateObject("WScript.Shell")',
    ...(env.GIT_DESK_HOME ? [`shell.Environment("Process")("GIT_DESK_HOME") = ${vbs(env.GIT_DESK_HOME)}`] : []),
    `shell.Run ${vbs(line)}, 0, False`,
    '',
  ].join('\r\n')
}

/** The folder install.sh puts the commands in. */
const BIN_DIR = process.env.GIT_DESK_BIN ?? join(homedir(), '.local', 'bin')

/** Installs from before the rename have only `git-desk`: add `reef`, which does the same. */
export function ensureReefCommand() {
  if (process.platform === 'win32') return
  const old = join(BIN_DIR, 'git-desk')
  const next = join(BIN_DIR, 'reef')
  if (!existsSync(old) || existsSync(next)) return
  writeFileAtomic(next, readFileSync(old), 0o755)
}

const APP = join(HOME_DIR, 'Reef.app')
const LINUX_ENTRY = join(
  process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'),
  'applications',
  'reef-launcher.desktop',
)
const WIN_LAUNCHER = join(HOME_DIR, 'launch.vbs')

/** Is the handler this Reef would make still there? */
export function linkHandlerPresent(): boolean {
  if (process.platform === 'darwin') return existsSync(join(APP, 'Contents', 'Info.plist'))
  if (process.platform === 'linux') return existsSync(LINUX_ENTRY)
  if (process.platform === 'win32') return existsSync(WIN_LAUNCHER)
  return false
}

/** Takes the reef:// handler away again (start at login was turned off). */
export async function removeLink() {
  if (process.platform === 'darwin') {
    if (!existsSync(APP)) return
    await run(
      '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister',
      ['-u', APP],
    ).catch(() => {})
    rmSync(APP, { recursive: true, force: true })
  } else if (process.platform === 'linux') {
    rmSync(LINUX_ENTRY, { force: true })
  } else if (process.platform === 'win32') {
    await run('reg', ['delete', 'HKCU\\Software\\Classes\\reef', '/f']).catch(() => {})
    rmSync(WIN_LAUNCHER, { force: true })
  }
}

/** Make reef://start start Reef. Safe to run again: it replaces what it made before. */
export async function registerLink(port: number) {
  if (process.platform === 'darwin') return registerMac(port)
  if (process.platform === 'linux') return registerLinux(port)
  if (process.platform === 'win32') return registerWindows(port)
}

async function registerMac(port: number) {
  // A background start for links, a start that opens the browser when opened by hand.
  const line = (open: boolean) => {
    const { args, env } = launchCommand(port, open)
    const vars = Object.entries(env).map(([k, v]) => `${k}=${sh(v)}`)
    return `env ${vars.join(' ')} nohup ${args.map(sh).join(' ')} >/dev/null 2>&1 &`
  }
  const source = join(HOME_DIR, 'reef-launcher.applescript')
  writeFileSync(
    source,
    `on open location theURL
\tdo shell script ${applescript(line(false))}
end open location

on run
\tdo shell script ${applescript(line(true))}
end run
`,
  )
  rmSync(APP, { recursive: true, force: true })
  try {
    await run('osacompile', ['-o', APP, source])
  } finally {
    rmSync(source, { force: true })
  }
  const plist = join(APP, 'Contents', 'Info.plist')
  const set = (key: string, type: string, value: string) => run('plutil', ['-replace', key, type, value, plist])
  await set('CFBundleIdentifier', '-string', 'dev.git-desk.launcher')
  await set('CFBundleName', '-string', 'Reef')
  await set('LSUIElement', '-bool', 'YES')
  await set('CFBundleURLTypes', '-json', '[{"CFBundleURLName":"Reef","CFBundleURLSchemes":["reef"]}]')
  // Reef's own icon; the applet's script icon if that fails.
  const png = join(realpathSync(process.argv[1]), '..', 'ui', 'icon-512.png')
  if (existsSync(png))
    await run('sips', ['-s', 'format', 'icns', png, '--out', join(APP, 'Contents', 'Resources', 'applet.icns')]).catch(
      () => {},
    )
  // Changing Info.plist breaks the applet's signature: sign it again, for this Mac only.
  await run('codesign', ['--force', '--sign', '-', APP])
  await run(
    '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister',
    ['-f', APP],
  )
}

async function registerLinux(port: number) {
  const { args, env } = launchCommand(port)
  writeFileAtomic(
    LINUX_ENTRY,
    `[Desktop Entry]
Type=Application
Name=Reef
Comment=Start Reef
Exec=env ${Object.entries(env)
      .map(([k, v]) => `${k}=${sh(v)}`)
      .join(' ')} ${args.map(sh).join(' ')}
NoDisplay=true
MimeType=x-scheme-handler/reef;
`,
    0o644,
  )
  await run('xdg-mime', ['default', 'reef-launcher.desktop', 'x-scheme-handler/reef'])
  await run('update-desktop-database', [join(LINUX_ENTRY, '..')]).catch(() => {})
}

async function registerWindows(port: number) {
  writeFileAtomic(WIN_LAUNCHER, windowsLauncher(port), 0o644)
  const key = 'HKCU\\Software\\Classes\\reef'
  const reg = (...a: string[]) => run('reg', ['add', ...a, '/f'])
  await reg(key, '/ve', '/d', 'URL:Reef')
  await reg(key, '/v', 'URL Protocol', '/d', '')
  await reg(`${key}\\shell\\open\\command`, '/ve', '/d', `wscript.exe "${WIN_LAUNCHER}"`)
}
