// GitHub Copilot CLI as an agent the app can start: a task runs as `copilot -p` in the
// repository (or a task folder), its output is a job like a script's, and a snapshot is
// taken before and after so the run shows as one step to look at or undo.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { CopilotInfo, CopilotMode, Job, TestBrowser } from '../../shared/types/index.ts'
import { execCommand, noCwdLookup, programPath } from '../platform/index.ts'
import { GitError } from '../git/index.ts'
import type { RepoRef } from '../git/index.ts'
import { startJob } from '../scripts/index.ts'
import { takeSnapshot } from '../undo/index.ts'
import { HOME_DIR } from '../storage/index.ts'

/** The Copilot CLI's command: GIT_DESK_COPILOT points to another one. */
const bin = () => process.env.GIT_DESK_COPILOT || 'copilot'

let version: { at: number; value: string | null } | null = null

function copilotVersion(): Promise<string | null> {
  if (version && Date.now() - version.at < 60_000) return Promise.resolve(version.value)
  return new Promise((resolve) => {
    execCommand(bin(), ['--version'], { timeout: 10_000 }, (err, out) => {
      const value = err ? null : String(out).trim().split('\n')[0] || 'installed'
      version = { at: Date.now(), value }
      resolve(value)
    })
  })
}

/** Instruction files Copilot CLI reads by itself. */
function rulesOf(repo: RepoRef): string[] {
  const found = ['AGENTS.md', '.github/copilot-instructions.md'].filter((f) => existsSync(join(repo.path, f)))
  const dir = join(repo.path, '.github', 'instructions')
  try {
    for (const f of readdirSync(dir, { recursive: true }) as string[])
      if (f.endsWith('.instructions.md')) found.push(`.github/instructions/${f}`)
  } catch {
    /* no path-specific instructions */
  }
  return found
}

export async function copilotInfo(repo: RepoRef): Promise<CopilotInfo> {
  return { version: await copilotVersion(), rules: rulesOf(repo) }
}

/**
 * Commands refused in the shell modes: the ones that reach the network or your secrets, and
 * the shells and interpreters that would run any of them inside another command line. The
 * denials are a guard rail, not a sandbox: an allowed command (a package script, a test
 * runner) can still do anything you can. So the default mode is `edit`, and text Reef did
 * not write itself (a test report, a review) goes to an agent that may only edit.
 */
const REFUSED = [
  'git push',
  'rm',
  'sudo',
  'curl',
  'wget',
  'nc',
  'ssh',
  'scp',
  'rsync',
  'gh',
  'security',
  'osascript',
  'open',
  'bash',
  'sh',
  'zsh',
  'eval',
  'python',
  'python3',
  'perl',
  'ruby',
  'node -e',
  'node --eval',
]

/**
 * What the agent may do without asking: it cannot ask here, so anything else is refused.
 * `edit` changes files and runs nothing; `safe` also runs commands, minus REFUSED; `all` runs
 * anything; `test` is `safe` that changes nothing (it may run npx: Playwright's CLI).
 */
export function permissions(mode: CopilotMode): string[] {
  if (mode === 'edit') return ['--allow-tool=write']
  const all = ['--allow-all-tools']
  if (mode === 'all') return all
  const deny = (cmds: string[]) => cmds.map((c) => `--deny-tool=shell(${c})`)
  const safe = [...all, ...deny([...REFUSED, 'npx', 'pnpm dlx', 'yarn dlx', 'bunx'])]
  if (mode === 'safe') return safe
  // test: it looks, runs and clicks, but leaves the files and the branch as they are
  return [
    ...all,
    ...deny(REFUSED),
    '--deny-tool=write',
    ...deny(
      ['commit', 'reset', 'checkout', 'switch', 'restore', 'stash', 'rebase', 'merge', 'clean'].map((c) => `git ${c}`),
    ),
  ]
}

/** For every npx Reef or the agent starts: a package's install scripts never run. */
export const NPX_ENV = { npm_config_ignore_scripts: 'true', npm_config_yes: 'true' }

/**
 * Playwright's packages that npx fetches for a test run, at versions picked by hand: never
 * "latest", which would run whatever was published last, with your test browser (or your
 * own Chrome) in reach. Move both together, to versions that have been out for some days.
 */
export const PLAYWRIGHT_MCP = '@playwright/mcp@0.0.87'
export const PLAYWRIGHT_CLI = '@playwright/cli@0.1.26'

/** Reef's test browser: one Chrome profile kept between runs, so a login stays. */
export const TEST_PROFILE = join(HOME_DIR, 'test-browser')

/**
 * A browser for this run only (Playwright's MCP server), next to the servers Copilot has already:
 * the test browser, or your Chrome through the Playwright Extension.
 */
export function browserMcp(browser: TestBrowser, outputDir?: string): string {
  const how = browser === 'chrome' ? ['--extension'] : ['--browser=chrome', `--user-data-dir=${TEST_PROFILE}`]
  // screenshots go to the run's folder, to show with its report
  if (outputDir) how.push(`--output-dir=${outputDir}`)
  return JSON.stringify({
    mcpServers: {
      playwright: {
        type: 'local',
        command: 'npx',
        args: ['-y', PLAYWRIGHT_MCP, ...how],
        env: NPX_ENV,
        tools: ['*'],
      },
    },
  })
}

export function runCopilot(
  repo: RepoRef,
  prompt: string,
  mode: CopilotMode,
  more: {
    resume?: boolean
    model?: string
    label?: string
    browser?: TestBrowser
    outputDir?: string
    testRun?: string
    /** After the run, with its id (the snapshot is taken first). */
    onDone?: (jobId: string) => Promise<void>
  } = {},
): Job {
  const task = prompt.trim()
  if (!task) throw new GitError('Write what Copilot should do')
  if (!['safe', 'edit', 'all', 'test'].includes(mode)) throw new GitError('Unknown permission mode')
  const model = more.model?.trim()
  if (model && !/^[\w.:-]+$/.test(model)) throw new GitError('That model name is not valid')
  const test = mode === 'test'
  const browser = more.browser ?? 'profile'
  const terminal = test && browser === 'terminal'
  const args = ['-p', task, ...permissions(mode)]
  // no MCP server in the terminal mode: it runs Playwright's command line, which saves
  // screenshots and logs in the run's folder and keeps the login in the test profile
  const dirs = terminal ? [more.outputDir, TEST_PROFILE].filter((d): d is string => !!d) : []
  for (const d of dirs) mkdirSync(d, { recursive: true, mode: 0o700 })
  args.push(...dirs.map((d) => `--add-dir=${d}`))
  if (test && !terminal) args.push(`--additional-mcp-config=${browserMcp(browser, more.outputDir)}`)
  if (more.resume) args.push('--continue')
  if (model) args.push(`--model=${model}`)
  const how = !test
    ? ''
    : terminal
      ? ' --add-dir=<run folder> --add-dir=<test browser> (Playwright in the terminal)'
      : ` --additional-mcp-config=<playwright ${browser === 'chrome' ? '--extension' : 'test browser'}>`
  const shown = `copilot ${more.resume ? '--continue ' : ''}-p "…" ${permissions(mode).join(' ')}${how}${model ? ` --model=${model}` : ''}`
  // before: so the run is one step in the timeline, whatever was there already
  void takeSnapshot(repo).catch(() => null)
  const job: Job = startJob(repo, test ? 'copilot test' : 'copilot', bin(), args, {
    shown,
    prompt: test ? `Test ${more.label ?? 'the branch'}` : (more.label ?? task),
    test,
    testRun: more.testRun,
    kind: 'copilot',
    env: { ...NPX_ENV, ...(terminal && more.outputDir ? { PLAYWRIGHT_MCP_OUTPUT_DIR: more.outputDir } : {}) },
    onDone: async () => {
      await takeSnapshot(repo)
      await more.onDone?.(job.id)
    },
  })
  return job
}

const sh = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`

/** Opens a terminal window in the folder with Copilot running, for working with it by hand. */
export function openCopilotTerminal(repo: RepoRef): void {
  const dir = repo.path
  if (process.platform === 'darwin') {
    const cmd = `cd ${sh(dir)} && ${bin()}`
    const script = `tell application "Terminal"\nactivate\ndo script "${cmd.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"\nend tell`
    spawn('osascript', ['-e', script], { detached: true, stdio: 'ignore' }).unref()
  } else if (process.platform === 'win32') {
    // cmd.exe by its full path, and told not to look for programs in the repository's folder
    const cmd = process.env.ComSpec ?? programPath('cmd')
    spawn(cmd, ['/c', 'start', 'Copilot', cmd, '/k', bin()], {
      cwd: dir,
      env: noCwdLookup(process.env),
      detached: true,
      stdio: 'ignore',
    }).unref()
  } else {
    spawn('x-terminal-emulator', ['-e', bin()], { cwd: dir, detached: true, stdio: 'ignore' }).unref()
  }
}
