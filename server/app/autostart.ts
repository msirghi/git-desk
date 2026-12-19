// Start Reef at login, in the background (no browser tab): a LaunchAgent on macOS (started
// again if it crashes), an autostart entry on Linux, a script in the Startup folder on
// Windows. It takes effect at the next login; nothing starts now.
import { existsSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { launchCommand, linkHandlerPresent, registerLink, removeLink, sh, windowsLauncher, xml } from './launcher.ts'
import { HOME_DIR, readJson, writeFileAtomic, writeJson } from '../storage/index.ts'

const LABEL = 'dev.reef'
const PLATFORM = process.platform
const DIR =
  process.env.REEF_AUTOSTART_DIR ??
  (PLATFORM === 'darwin'
    ? join(homedir(), 'Library', 'LaunchAgents')
    : PLATFORM === 'win32'
      ? join(
          process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'),
          'Microsoft',
          'Windows',
          'Start Menu',
          'Programs',
          'Startup',
        )
      : join(homedir(), '.config', 'autostart'))
const FILE = join(DIR, PLATFORM === 'darwin' ? `${LABEL}.plist` : PLATFORM === 'win32' ? 'Reef.vbs' : 'reef.desktop')
/** The entry versions before 1.2 made under Reef's old name (git-desk); Windows kept Reef.vbs. */
const LEGACY_FILE =
  PLATFORM === 'win32' ? null : join(DIR, PLATFORM === 'darwin' ? 'dev.git-desk.plist' : 'git-desk.desktop')

export const autostartSupported = PLATFORM === 'darwin' || PLATFORM === 'linux' || PLATFORM === 'win32'

export function autostartOn(): boolean {
  return autostartSupported && existsSync(FILE)
}

export function setAutostart(on: boolean, port: number): boolean {
  if (!autostartSupported) throw new Error('Starting at login is available on macOS, Linux and Windows')
  if (!on) {
    rmSync(FILE, { force: true })
    return false
  }
  const { args, env } = launchCommand(port)
  if (PLATFORM === 'darwin') {
    writeFileAtomic(
      FILE,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${args.map((a) => `    <string>${xml(a)}</string>`).join('\n')}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
${Object.entries(env)
  .map(([k, v]) => `    <key>${k}</key>\n    <string>${xml(v)}</string>`)
  .join('\n')}
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <!-- Started again after a crash; not after "reef stop" or an update, which exit cleanly. -->
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
</dict>
</plist>
`,
      0o644,
    )
  } else if (PLATFORM === 'win32') {
    writeFileAtomic(FILE, windowsLauncher(port), 0o644)
  } else {
    writeFileAtomic(
      FILE,
      `[Desktop Entry]
Type=Application
Name=Reef
Comment=Local Git client in the browser
Exec=env ${Object.entries(env)
        .map(([k, v]) => `${k}=${sh(v)}`)
        .join(' ')} ${args.map(sh).join(' ')}
X-GNOME-Autostart-enabled=true
NoDisplay=true
`,
      0o644,
    )
  }
  return true
}

const MARK = join(HOME_DIR, 'launch.json')
interface Mark {
  /** The command the reef:// handler runs, to make it again when that changes. */
  link?: string
}

/**
 * Start at login, with the reef://start link that goes with it: both on or both off, and
 * only when you turn them on (Settings → App, or `reef --autostart`). A new LaunchAgent and
 * a URL handler are what a company's security tools look for, so Reef never adds them by itself.
 */
export async function setStartAtLogin(on: boolean, port: number): Promise<boolean> {
  setAutostart(on, port)
  if (on) {
    await registerLink(port)
    rememberLink(port)
  } else {
    await removeLink()
    writeJson(MARK, {})
  }
  return on
}

function rememberLink(port: number) {
  const { args, env } = launchCommand(port)
  writeJson(MARK, { link: JSON.stringify({ args, home: env.REEF_HOME }) } satisfies Mark)
}

/**
 * Run by the installed release as it starts, in the background: when start at login is on, both it and the reef://start link made again for this version.
 * Never stops Reef from starting: what fails is written to the log and tried next time.
 */
export async function setupLaunch(port: number) {
  const attempt = async (what: string, fn: () => unknown) => {
    try {
      await fn()
      return true
    } catch (e) {
      console.error(`  Could not ${what}: ${e instanceof Error ? e.message : String(e)}`)
      return false
    }
  }
  if (!autostartSupported) return
  // start at login turned on by a version from before 1.2: the same, under Reef's own name
  if (LEGACY_FILE && existsSync(LEGACY_FILE)) {
    rmSync(LEGACY_FILE, { force: true })
    await attempt('move start at login to its new name', () => setAutostart(true, port))
  }
  if (!autostartOn()) {
    // left from a version that added it by itself: it goes with start at login
    if (linkHandlerPresent()) await attempt('remove reef://start', removeLink)
    return
  }
  await attempt('refresh start at login', () => setAutostart(true, port))
  // The program and home it starts, not PATH: that differs between a terminal and a login.
  const { args, env } = launchCommand(port)
  const link = JSON.stringify({ args, home: env.REEF_HOME })
  if (readJson<Mark>(MARK, {}).link !== link || !linkHandlerPresent()) {
    if (await attempt('set up reef://start', () => registerLink(port))) rememberLink(port)
  }
}
