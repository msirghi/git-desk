// Start Git Desk at login, in the background (no browser tab): a LaunchAgent on macOS,
// an autostart entry on Linux. It takes effect at the next login; nothing starts now.
import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const LABEL = 'dev.git-desk'
const DIR =
  process.env.GIT_DESK_AUTOSTART_DIR ??
  (process.platform === 'darwin' ? join(homedir(), 'Library', 'LaunchAgents') : join(homedir(), '.config', 'autostart'))
const FILE = join(DIR, process.platform === 'darwin' ? `${LABEL}.plist` : 'git-desk.desktop')

export const autostartSupported = process.platform === 'darwin' || process.platform === 'linux'

export function autostartOn(): boolean {
  return autostartSupported && existsSync(FILE)
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const sh = (s: string) => `"${s.replace(/(["\\$`])/g, '\\$1')}"`

export function setAutostart(on: boolean, port: number): boolean {
  if (!autostartSupported) throw new Error('Starting at login is available on macOS and Linux')
  if (!on) {
    rmSync(FILE, { force: true })
    return false
  }
  const args = [process.execPath, realpathSync(process.argv[1]), '--port', String(port), '--no-open']
  const env: Record<string, string> = { PATH: process.env.PATH ?? '/usr/bin:/bin' }
  if (process.env.GIT_DESK_HOME) env.GIT_DESK_HOME = process.env.GIT_DESK_HOME
  mkdirSync(DIR, { recursive: true })
  if (process.platform === 'darwin') {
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
</dict>
</plist>
`,
    )
  } else {
    writeFileSync(
      FILE,
      `[Desktop Entry]
Type=Application
Name=Git Desk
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
