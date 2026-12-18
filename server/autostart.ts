// Start Reef at login, in the background (no browser tab): a LaunchAgent on macOS (started
// again if it crashes), an autostart entry on Linux, a script in the Startup folder on
// Windows. It takes effect at the next login; nothing starts now.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  ensureReefCommand,
  launchCommand,
  linkHandlerPresent,
  registerLink,
  sh,
  windowsLauncher,
  xml,
} from './launcher.ts'
import { HOME_DIR } from './store.ts'

const LABEL = 'dev.git-desk'
const PLATFORM = process.platform
const DIR =
  process.env.GIT_DESK_AUTOSTART_DIR ??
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
const FILE = join(
  DIR,
  PLATFORM === 'darwin' ? `${LABEL}.plist` : PLATFORM === 'win32' ? 'Reef.vbs' : 'git-desk.desktop',
)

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
  mkdirSync(DIR, { recursive: true })
  if (PLATFORM === 'darwin') {
    writeFileSync(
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
    )
  } else if (PLATFORM === 'win32') {
    writeFileSync(FILE, windowsLauncher(port))
  } else {
    writeFileSync(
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
    )
  }
  return true
}

const MARK = join(HOME_DIR, 'launch.json')
interface Mark {
  /** Autostart was turned on once by itself; after that only the user changes it. */
  autostart?: boolean
  /** The command the reef:// handler runs, to make it again when that changes. */
  link?: string
}

/**
 * Run by the installed release as it starts, in the background: the `reef` command,
 * start at login (on the first run; refreshed after that), and the reef://start link.
 * Never stops Reef from starting: what fails is written to the log and tried next time.
 */
export async function setupLaunch(port: number) {
  let mark: Mark = {}
  try {
    mark = JSON.parse(readFileSync(MARK, 'utf8')) as Mark
  } catch {
    // first run
  }
  const save = () => writeFileSync(MARK, JSON.stringify(mark, null, 2) + '\n')
  const attempt = async (what: string, fn: () => unknown) => {
    try {
      await fn()
      return true
    } catch (e) {
      console.error(`  Could not ${what}: ${e instanceof Error ? e.message : String(e)}`)
      return false
    }
  }
  await attempt('add the reef command', ensureReefCommand)
  if (autostartSupported) {
    if (!mark.autostart) {
      if (await attempt('turn on start at login', () => setAutostart(true, port))) {
        mark.autostart = true
        save()
        console.log('  Reef will start when you log in. Turn it off in Settings → App.\n')
      }
    } else if (autostartOn()) await attempt('refresh start at login', () => setAutostart(true, port))
  }
  // The program and home it starts, not PATH: that differs between a terminal and a login.
  const { args, env } = launchCommand(port)
  const link = JSON.stringify({ args, home: env.GIT_DESK_HOME })
  if (mark.link !== link || !linkHandlerPresent()) {
    if (await attempt('set up reef://start', () => registerLink(port))) {
      mark.link = link
      save()
    }
  }
}
