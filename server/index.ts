#!/usr/bin/env node
// git-desk — the command.
//   git-desk                     start the app (or just open it, when it is already running)
//   git-desk --root ~/work       also scan ~/work for repositories (saved)
//   git-desk update              install the latest release and restart
//   git-desk update --from <tgz> install a release archive from disk
//   git-desk version | stop
// Start options: --port <port> (default 4321), --no-open, --dev (API only; the UI comes from Vite)
import { execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { startServer } from './http.ts'
import { HOME_DIR, addRoot, readConfig, readToken } from './store.ts'
import { APP_DIR, UI_DIR, VERSION, install, latestVersion, newer } from './update.ts'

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
  console.log(`git-desk [--root <folder>] [--port <port>] [--no-open]
git-desk update [--from <archive.tgz>]
git-desk version
git-desk stop`)
} else if (command === 'version') {
  const latest = await latestVersion(true)
  console.log(
    `Git Desk ${VERSION}${latest && newer(latest, VERSION) ? ` — ${latest} is available: git-desk update` : ''}`,
  )
} else if (command === 'stop') {
  console.log((await stop()) ? 'Stopped.' : 'Git Desk is not running.')
} else if (command === 'update') {
  const from = value('--from')
  console.log(from ? `Installing ${from}…` : 'Downloading the latest release…')
  const version = await install(from)
  const wasRunning = await stop()
  if (wasRunning) startInstalled(['--no-open'])
  console.log(`Git Desk ${version} installed${wasRunning ? ' and restarted' : ''}.`)
} else if (command === 'start') {
  await start()
} else {
  console.error(`Unknown command “${command}”. Try git-desk help.`)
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
    console.error('The UI is not built yet: run `pnpm build` in the git-desk folder first.')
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
      console.log(`Git Desk is already running on port ${port}. Opening it.`)
      openBrowser(link)
      process.exit(0)
    }
    throw e
  }

  if (!dev) {
    writeFileSync(PID_FILE, String(process.pid))
    const cleanup = () => {
      if (runningPid() === process.pid) rmSync(PID_FILE, { force: true })
      process.exit(0)
    }
    process.on('SIGTERM', cleanup)
    process.on('SIGINT', cleanup)
  }

  const roots = readConfig().roots
  console.log(`\n  Git Desk ${VERSION}  →  ${link}\n`)
  console.log(
    roots.length
      ? `  Scanning: ${roots.join(', ')}\n`
      : `  No folders yet: add one in the app or with --root <folder>\n`,
  )
  openBrowser(link)
}
