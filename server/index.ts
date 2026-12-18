#!/usr/bin/env node
// reef — the command (git-desk is the same command under its old name).
//   reef                     start the app (or just open it, when it is already running)
//   reef --root ~/work       also scan ~/work for repositories (saved)
//   reef update              install the latest release and restart
//   reef update --from <tgz> install a release archive from disk (its .sig next to it, or --unsigned)
//   reef version | stop
//   reef reset-token         sign every browser out (a new link is printed)
// Start options: --port <port> (default 4321), --no-open, --dev (API only; the UI comes from Vite)
import { execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { startServer } from './http.ts'
import { addRoot, readConfig, readToken, resetToken } from './store.ts'
import { HOME_DIR, writeFileAtomic } from './storage.ts'
import { APP_DIR, PACKAGED, UI_DIR, VERSION, install, latestVersion, newer } from './update.ts'
import { setupLaunch } from './autostart.ts'
import { trustSystemCertificates } from './systemCa.ts'

// before anything reaches Jira or GitHub: a company proxy's certificate is trusted like the system trusts it
trustSystemCertificates()

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(name)
const value = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const PID_FILE = join(HOME_DIR, 'server.pid')
const port = Number(value('--port') ?? process.env.GIT_DESK_PORT ?? 4321)

function runningPid(): number | null {
  try {
    const pid = Number(readFileSync(PID_FILE, 'utf8'))
    process.kill(pid, 0) // throws when no such process
    return pid
  } catch {
    return null
  }
}

async function stop(): Promise<boolean> {
  const pid = runningPid()
  if (!pid) return false
  process.kill(pid, 'SIGTERM')
  for (let i = 0; i < 50 && runningPid(); i++) await new Promise((r) => setTimeout(r, 100))
  return true
}

/** Start the installed app in the background, detached from this terminal. */
function startInstalled(extra: string[] = []) {
  const child = spawn(process.execPath, [join(APP_DIR, 'git-desk.mjs'), '--port', String(port), ...extra], {
    detached: true,
    stdio: 'ignore',
  })
  child.unref()
}

function openBrowser(url: string) {
  if (flag('--no-open')) return
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open'
  execFile(cmd, [url], () => {})
}

const command = args[0] && !args[0].startsWith('-') ? args[0] : 'start'

if (command === 'help' || flag('--help') || flag('-h')) {
  console.log(`reef [--root <folder>] [--port <port>] [--no-open]
reef update [--from <archive.tgz> [--unsigned]]
reef version
reef stop
reef reset-token

git-desk is the same command under its old name.`)
} else if (command === 'version') {
  const latest = await latestVersion(true)
  console.log(`Reef ${VERSION}${latest && newer(latest, VERSION) ? ` — ${latest} is available: reef update` : ''}`)
} else if (command === 'stop') {
  console.log((await stop()) ? 'Stopped.' : 'Reef is not running.')
} else if (command === 'reset-token') {
  const wasRunning = await stop()
  const token = resetToken()
  const restart = wasRunning && PACKAGED
  if (restart) startInstalled(['--no-open'])
  console.log(`New token made: every browser is signed out.
Sign in again with http://localhost:${port}/auth?token=${token}${wasRunning && !restart ? '\n(Reef was stopped: start it again.)' : ''}`)
} else if (command === 'update') {
  const from = value('--from')
  console.log(from ? `Installing ${from}…` : 'Downloading the latest release…')
  const version = await install(from, { unsigned: flag('--unsigned') })
  const wasRunning = await stop()
  if (wasRunning) startInstalled(['--no-open'])
  console.log(`Reef ${version} installed${wasRunning ? ' and restarted' : ''}.`)
} else if (command === 'start') {
  await start()
} else {
  console.error(`Unknown command “${command}”. Try reef help.`)
  process.exit(1)
}

async function start() {
  const dev = flag('--dev')
  const root = value('--root')
  if (root) {
    try {
      addRoot(root)
    } catch (e) {
      console.error(e instanceof Error ? e.message : String(e))
      process.exit(1)
    }
  }

  const token = readToken()
  const uiPort = dev ? Number(value('--ui-port') ?? 5180) : port
  const link = `http://localhost:${uiPort}/auth?token=${token}`

  if (!dev && !existsSync(join(UI_DIR, 'index.html'))) {
    console.error('The UI is not built yet: run `pnpm build` in the source folder first.')
    process.exit(1)
  }

  let server: Awaited<ReturnType<typeof startServer>>
  try {
    server = await startServer({
      port,
      token,
      staticDir: dev ? null : UI_DIR,
      origins: ['localhost', '127.0.0.1', '[::1]'].map((h) => `http://${h}:${uiPort}`),
      // After an update from the UI: hand the port to the new version, then leave.
      onRestart: () => {
        server.close(() => {
          rmSync(PID_FILE, { force: true })
          startInstalled(['--no-open'])
          process.exit(0)
        })
        server.closeAllConnections()
      },
    })
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      console.log(`Reef is already running on port ${port}. Opening it.`)
      openBrowser(link)
      process.exit(0)
    }
    throw e
  }

  if (!dev) {
    writeFileAtomic(PID_FILE, String(process.pid))
    const cleanup = () => {
      if (runningPid() === process.pid) rmSync(PID_FILE, { force: true })
      process.exit(0)
    }
    process.on('SIGTERM', cleanup)
    process.on('SIGINT', cleanup)
  }

  const roots = readConfig().roots
  console.log(`\n  Reef ${VERSION}  →  ${link}\n`)
  console.log(
    roots.length
      ? `  Scanning: ${roots.join(', ')}\n`
      : `  No folders yet: add one in the app or with --root <folder>\n`,
  )
  openBrowser(link)
  if (PACKAGED && !dev) void setupLaunch(port)
}
