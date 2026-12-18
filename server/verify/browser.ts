// The test browser: its own profile, opened by hand to log in, and how the agent drives it
// (Playwright's tools, or its command line).
import { execFile, spawn } from 'node:child_process'
import { mkdirSync, readlinkSync } from 'node:fs'
import { join } from 'node:path'
import type { TestBrowser, TestOptions, TestScreens } from '../../shared/types/index.ts'
import { spawnCommand } from '../platform/index.ts'
import { NPX_ENV, PLAYWRIGHT_CLI, TEST_PROFILE } from '../copilot/index.ts'
import { runDir } from './testRuns.ts'
import { GitError } from '../git/index.ts'
import type { RepoRef } from '../git/index.ts'
import { validUrl } from './plan.ts'

/** Chrome holds its profile while it runs: the lock names the process ("host-1234"). */
export function profileInUse(): boolean {
  if (process.platform === 'win32') return false
  try {
    const pid = Number(readlinkSync(join(TEST_PROFILE, 'SingletonLock')).split('-').pop())
    if (!pid) return false
    process.kill(pid, 0)
    return true
  } catch {
    return false // no lock, or one left by a Chrome that is gone
  }
}

/** Opens the test browser at the app, for logging in by hand; the login stays for the tests. */
export function openTestBrowser(raw: string): Promise<void> {
  const url = validUrl(raw)
  mkdirSync(TEST_PROFILE, { recursive: true, mode: 0o700 })
  const flags = [`--user-data-dir=${TEST_PROFILE}`, '--no-first-run', '--no-default-browser-check', url]
  if (process.platform === 'win32') {
    // Start-Process finds Chrome the way the Run box does. The arguments travel in an
    // environment variable, already quoted, so no shell reads the address as commands.
    const quoted = flags.map((f) => `"${f.replace(/"/g, '')}"`).join(' ')
    spawn(
      'powershell',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Start-Process -FilePath chrome -ArgumentList $env:REEF_CHROME_ARGS',
      ],
      { detached: true, stdio: 'ignore', env: { ...process.env, REEF_CHROME_ARGS: quoted } },
    ).unref()
    return Promise.resolve()
  }
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', ['-na', 'Google Chrome', '--args', ...flags]] : ['google-chrome', flags]
  return new Promise((resolve, reject) => {
    const child = execFile(cmd, args, { timeout: 15_000 }, (err) =>
      err && process.platform === 'darwin'
        ? reject(new GitError('Google Chrome was not found: the test browser needs it'))
        : resolve(),
    )
    child.on('error', () => reject(new GitError('Google Chrome was not found: the test browser needs it')))
    // on Linux Chrome keeps running in this process: let it go
    if (process.platform !== 'darwin') setTimeout(resolve, 1500)
  })
}

const SCREENS: Record<TestScreens, string> = {
  desktop: 'Test at a desktop size (1280×800).',
  mobile: 'Test at a phone size: resize the browser to 375×812 before you start.',
  both: 'Test at a desktop size (1280×800), then go through the plan again at a phone size (375×812). Say in each check which size it was.',
}

/** Playwright's command line, for a run: its own session, so runs never share a browser. */
const cliSession = (runId: string) => `gitdesk-${runId}`

const CLI = `npx -y ${PLAYWRIGHT_CLI}`

/** How to drive the browser: Playwright's tools (MCP), or its command line in the terminal. */
function browserHow(browser: TestBrowser, runId: string): string[] {
  if (browser !== 'terminal')
    return [
      'Use the Playwright browser tools: browser_navigate, browser_snapshot, browser_click, browser_type, browser_resize and the rest.',
      '',
      '- Screenshots: browser_take_screenshot, with the file name only (fail-1.png), no folder.',
      '- The console: browser_console_messages. The network: browser_network_requests.',
    ]
  const pw = `${CLI} -s=${cliSession(runId)}`
  const dir = runDir(runId)
  return [
    'There are no browser tools here: drive the browser with Playwright’s command line, in the terminal.',
    '',
    'Commands that are not written out in full are refused here, and nobody can approve them. So:',
    '',
    '- Run every command from the folder you start in: never `cd` anywhere else (not to /tmp either).',
    '- Type every command out in full, as below: no shell variables (`PW=…`, `$PW`), aliases, functions or scripts.',
    '- One browser command at a time; `| head -40` or `| tail -5` after it is fine.',
    '',
    `Every command starts with \`${pw}\` (its own browser session for this test). The commands:`,
    '',
    `- Open the browser first, exactly like this (put the app’s address in): \`${pw} open <address> --browser=chrome --profile=${TEST_PROFILE} --headed\`. That profile keeps the login between tests.`,
    `- See the page, with a ref for each element (e12): \`${pw} snapshot\`.`,
    `- Then: \`${pw} click e12\`, \`${pw} fill e15 "text"\`, \`${pw} type "text"\`, \`${pw} press Enter\`, \`${pw} select e7 "value"\`, \`${pw} goto <address>\`, \`${pw} resize 375 812\`. \`${pw} --help\` lists the rest.`,
    `- Screenshots, always into this folder: \`${pw} screenshot --filename=${join(dir, 'fail-1.png')}\` (fail-2.png for the next one…).`,
    `- The console: \`${pw} console warning\`. The network: \`${pw} requests\`.`,
    `- When you are done: \`${pw} close\`.`,
  ]
}

/** The task as sent: the one from the dialog, then the browser, screen sizes and your instructions. */
export function fullTask(o: TestOptions, runId: string, extra = ''): string {
  const out = [o.prompt.trim(), '']
  if (extra) out.push(extra.trim(), '')
  out.push('## The browser', '', ...browserHow(o.browser, runId), '')
  out.push('## Screen sizes', '', SCREENS[o.screens] ?? SCREENS.desktop)
  if (o.notes.trim()) out.push('', '## Instructions from the developer', '', o.notes.trim())
  return out.join('\n') + '\n'
}

/** Closes the run's Playwright browser if Copilot left it open, so the profile is free again. */
export function closeCliSession(repo: RepoRef, runId: string): void {
  const [cmd, ...args] = CLI.split(' ')
  const child = spawnCommand(cmd, [...args, `-s=${cliSession(runId)}`, 'close'], {
    cwd: repo.path,
    env: { ...process.env, ...NPX_ENV, PLAYWRIGHT_MCP_OUTPUT_DIR: runDir(runId) },
    stdio: 'ignore',
  })
  child.on('error', () => null)
  setTimeout(() => child.kill(), 60_000).unref()
}
