// "Test this branch": Copilot goes through what the branch changed in a browser and reports.
// Reef gathers what to test (the changes since the base, the ticket from the branch name,
// what imports the changed files) into one task; the run itself is a Copilot run in test mode.
import { execFile, spawn } from 'node:child_process'
import { mkdirSync, readFileSync, readlinkSync } from 'node:fs'
import { join } from 'node:path'
import type { BranchTest, Job, TestBrowser, TestOptions, TestScope, TestScreens } from '../shared/types.ts'
import { spawnCommand } from './command.ts'
import { PLAYWRIGHT_CLI, TEST_PROFILE, runCopilot } from './copilot.ts'
import { jobOutput, runScript, scriptsOf, setNext, stopJob } from './scripts.ts'
import {
  REPORT_END,
  REPORT_START,
  lastFailed,
  markPosted,
  newRunId,
  problemsOf,
  reportIn,
  runDir,
  saveRun,
  testRun,
} from './testRuns.ts'
import { GitError, git, gitMaybe } from './git.ts'
import { impactOf } from './impact.ts'
import { commentText, jiraIssue, jiraReady, keyIn } from './jira.ts'
import { addComment } from './pullMore.ts'
import { gh, localCopyOf, pullRef, type PullRef } from './github.ts'
import { addTask } from './tasks.ts'
import { baseBranch, listRepos, remoteOf, type RepoRef } from './repos.ts'
import { mutateRepository } from './repository.ts'
import { repoSettings, setRepoSettings } from './store.ts'

const MAX_FILES = 80
const MAX_TICKET = 8000

/** Where the app most likely runs: the dev server's usual port. */
function guessUrl(dir: string): string {
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    const dev = `${pkg.scripts?.dev ?? ''} ${pkg.scripts?.start ?? ''}`
    const deps = { ...pkg.dependencies, ...pkg.devDependencies }
    if (/\bng serve\b/.test(dev) || '@angular/core' in deps) return 'http://localhost:4200'
    if (/\bvite\b/.test(dev) || 'vite' in deps) return 'http://localhost:5173'
  } catch {
    /* no package.json */
  }
  return 'http://localhost:3000'
}

function validUrl(raw: string): string {
  const url = raw.trim()
  try {
    const u = new URL(url)
    if (u.protocol === 'http:' || u.protocol === 'https:') return url
  } catch {
    /* not a URL */
  }
  throw new GitError('The app’s address should look like http://localhost:3000')
}

async function changedFiles(repo: RepoRef, from: string | null): Promise<BranchTest['files']> {
  const [diff, untracked] = await Promise.all([
    // the working tree against where the branch began (commits and uncommitted changes both),
    // or against the last commit for the uncommitted changes only
    gitMaybe(repo.path, ['diff', '--name-status', '-M', from ?? 'HEAD']),
    gitMaybe(repo.path, ['ls-files', '--others', '--exclude-standard']),
  ])
  const files: BranchTest['files'] = []
  for (const line of (diff ?? '').split('\n')) {
    const [status, ...paths] = line.split('\t')
    if (status && paths.length) files.push({ status: status[0], path: paths[paths.length - 1] })
  }
  for (const path of (untracked ?? '').split('\n')) if (path) files.push({ status: 'A', path })
  return files
}

function promptFor(
  t: Pick<BranchTest, 'branch' | 'base' | 'mergeBase' | 'files' | 'commits' | 'ticket' | 'url' | 'scope'>,
  key: string | null,
  ticketText: string | null,
  affected: string[],
  tests: string[],
  lastProblems: string | null,
) {
  const only = t.scope === 'uncommitted'
  const range = !only && t.mergeBase ? t.mergeBase.slice(0, 10) : 'HEAD'
  const shown = t.files.slice(0, MAX_FILES)
  const out = [
    only
      ? `Test the uncommitted changes on the branch \`${t.branch}\` and report what you find. Test what these files change, and what they could break; not the rest of the branch.`
      : `Test the work on the branch \`${t.branch}\` and report what you find.`,
    'You are testing, not fixing: do not change, create or delete any file, and leave git as it is.',
    '',
    '## What changed',
    '',
    only
      ? 'The changes not committed yet:'
      : t.mergeBase
        ? `Compared with \`${t.base}\` (where the branch began, ${range}), uncommitted changes included:`
        : 'The uncommitted changes:',
    '',
    ...shown.map((f) => `- ${f.status} ${f.path}`),
    ...(t.files.length > shown.length ? [`- … and ${t.files.length - shown.length} more`] : []),
    ...(t.files.length ? [] : ['- (nothing yet)']),
    '',
    `Read them with \`git diff ${range}\`; new files (status A) are not in git yet, read them directly.`,
  ]
  if (t.commits.length)
    out.push(
      '',
      only ? 'Earlier commits on this branch, for context:' : 'Commits on this branch:',
      '',
      ...t.commits.map((c) => `- ${c}`),
    )

  out.push('', '## What it should do', '')
  if (ticketText) out.push(ticketText.trim())
  else if (t.ticket) out.push(`The ticket ${t.ticket.key}: ${t.ticket.summary} (${t.ticket.url})`)
  else if (key)
    out.push(
      `The ticket is ${key}, but its text could not be read: judge what was meant from the changes and the commit messages.`,
    )
  else out.push('No ticket was found: judge what was meant from the changes and the commit messages.')

  if (affected.length || tests.length) {
    out.push('', '## What else could break', '')
    if (affected.length) out.push('Files that import the changed ones:', '', ...affected.map((p) => `- ${p}`), '')
    if (tests.length) out.push('Tests that cover them:', '', ...tests.map((p) => `- ${p}`), '')
    out.pop()
  }

  if (lastProblems)
    out.push('', '## Problems the last test of this branch found', '', 'Check these again first:', '', lastProblems)

  out.push(
    '',
    '## How to test',
    '',
    '1. Read the diff and the code around it. Work out which pages, components and API endpoints the changes reach.',
    '2. Make a short test plan: every requirement and acceptance criterion of the ticket, every behaviour the code changed, edge cases (empty data, errors, long values, many rows), and the features next to the change that could break.',
    `3. The app is running at ${t.url}. Go through the plan in the browser (see “The browser” below), as a user would: open pages, click, type, and read what is on the screen. Do not start, stop or restart any server; if the app does not answer, say so in the report.`,
    '4. If there are tests for the changed code, run them.',
    '5. For each problem you find, look for the cause in the code and name the file and line, and take a screenshot of it, named fail-1.png, fail-2.png…',
    '6. Look at the browser console and the network requests on the pages you tested, and at the page snapshots for accessibility: buttons, links and fields without a name, images without alt text.',
    '',
    '## Report',
    '',
    'Finish with the report, in Markdown, between these two lines, exactly as written:',
    '',
    REPORT_START,
    REPORT_END,
    '',
    'In the report:',
    '',
    '- **Verdict**: passed, failed, or could not test, in one line.',
    '- **Checked**: one line per check: ✅ or ❌, what you did and what you saw.',
    '- **Problems**: for each ❌, what happens, what should happen, the likely cause as `file:line`, and its screenshot as `![what it shows](fail-1.png)`.',
    '- **Missing**: what the ticket asks for that the code does not do.',
    '- **Unasked**: what the code changes that the ticket does not mention.',
    '- **Console**: errors and warnings in the browser console, or none.',
    '- **Network**: requests that failed (4xx, 5xx, no answer), or none.',
    '- **Accessibility**: what a screen reader or keyboard user would miss, or none.',
  )
  return out.join('\n') + '\n'
}

/** What a test of the branch checked out now would cover, with the task for the agent. */
export async function branchTest(repo: RepoRef, wanted?: string): Promise<BranchTest> {
  const settings = repoSettings(repo.path)
  const scope: TestScope = wanted === 'uncommitted' || wanted === 'branch' ? wanted : (settings.testScope ?? 'branch')
  const branch = (await git(repo.path, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim()
  const base = await baseBranch(repo.path)
  let mergeBase: string | null = null
  if (branch !== base)
    for (const ref of [`refs/remotes/origin/${base}`, `refs/heads/${base}`]) {
      mergeBase = (await gitMaybe(repo.path, ['merge-base', 'HEAD', ref]))?.trim() || null
      if (mergeBase) break
    }
  const [files, log] = await Promise.all([
    changedFiles(repo, scope === 'uncommitted' ? null : mergeBase),
    mergeBase ? gitMaybe(repo.path, ['log', '--format=%s', '-n', '30', `${mergeBase}..HEAD`]) : null,
  ])
  const commits = (log ?? '').split('\n').filter(Boolean)

  // the ticket: from the branch name, else from a commit message
  let ticket: BranchTest['ticket'] = null
  let ticketText: string | null = null
  let ticketError: string | undefined
  const key = keyIn(branch) ?? commits.map((c) => keyIn(c)).find(Boolean) ?? null
  if (key && jiraReady()) {
    try {
      const issue = await jiraIssue(key)
      ticket = { key: issue.key, summary: issue.summary, url: issue.url }
      ticketText =
        issue.text.length > MAX_TICKET
          ? `${issue.text.slice(0, MAX_TICKET)}\n… (cut: read the rest in Jira)`
          : issue.text
    } catch (e) {
      ticketError = `${key}: ${e instanceof Error ? e.message : String(e)}`
    }
  } else if (key) ticketError = `${key}: connect Jira in Settings to read it`

  // what imports the changed files, and their tests (JavaScript and TypeScript)
  let affected: string[] = []
  let tests: string[] = []
  const paths = files.filter((f) => f.status !== 'D').map((f) => f.path)
  if (paths.length) {
    try {
      const impact = await impactOf(repo, paths)
      const changed = new Set(paths)
      affected = [
        ...new Set(impact.files.flatMap((f) => f.importers.map((i) => i.path)).filter((p) => !changed.has(p))),
      ]
        .filter((p) => !impact.tests.includes(p))
        .slice(0, 30)
      tests = impact.tests.slice(0, 30)
    } catch {
      /* the plan works without it */
    }
  }

  const url = settings.testUrl || guessUrl(repo.path)
  const last = lastFailed(repo.path, branch)
  const t = { branch, base, mergeBase, files, commits, ticket, ticketError, url, scope }
  const problems = last ? problemsOf(last.report) : ''
  return {
    ...t,
    browser: settings.testBrowser ?? 'profile',
    screens: settings.testScreens ?? 'desktop',
    notes: settings.testNotes ?? '',
    start: settings.testStart ?? '',
    rounds: settings.testRounds ?? 0,
    envs: settings.testEnvs ?? [],
    scripts: scriptsOf(repo).scripts.map((x) => x.name),
    lastFailed: last ? { id: last.run.id, failed: last.run.failed, ended: last.run.ended } : null,
    prompt: promptFor(t, key, ticketText, affected, tests, problems || null),
  }
}

/** Chrome holds its profile while it runs: the lock names the process ("host-1234"). */
function profileInUse(): boolean {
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
function fullTask(o: TestOptions, runId: string, extra = ''): string {
  const out = [o.prompt.trim(), '']
  if (extra) out.push(extra.trim(), '')
  out.push('## The browser', '', ...browserHow(o.browser, runId), '')
  out.push('## Screen sizes', '', SCREENS[o.screens] ?? SCREENS.desktop)
  if (o.notes.trim()) out.push('', '## Instructions from the developer', '', o.notes.trim())
  return out.join('\n') + '\n'
}

/** Closes the run's Playwright browser if Copilot left it open, so the profile is free again. */
function closeCliSession(repo: RepoRef, runId: string): void {
  const [cmd, ...args] = CLI.split(' ')
  const child = spawnCommand(cmd, [...args, `-s=${cliSession(runId)}`, 'close'], {
    cwd: repo.path,
    env: { ...process.env, PLAYWRIGHT_MCP_OUTPUT_DIR: runDir(runId) },
    stdio: 'ignore',
  })
  child.on('error', () => null)
  setTimeout(() => child.kill(), 60_000).unref()
}

/** Whether something answers at the address (any HTTP answer counts). */
async function answers(url: string): Promise<boolean> {
  try {
    await fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'manual' })
    return true
  } catch {
    return false
  }
}

/** Starts the app with one of its scripts when nothing answers yet; the job, to stop it after. */
async function startApp(repo: RepoRef, script: string, url: string): Promise<Job | null> {
  if (!script || (await answers(url))) return null
  const job = runScript(repo, script)
  const until = Date.now() + 120_000
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 1000))
    const now = jobOutput(job.id, job.offset)
    if (now.status !== 'running') throw new GitError(`${script} stopped before the app answered: see it in Scripts`)
    if (await answers(url)) return job
  }
  stopJob(job.id)
  throw new GitError(`Nothing answered at ${url} two minutes after ${script} started`)
}

interface Loop {
  repo: RepoRef
  o: TestOptions
  branch: string
  ticket: string | null
  /** The app, when the test started it: stopped when the last round ends. */
  app: Job | null
}

/** One test: a Copilot run in test mode; when it ends its run is saved, and a fix may follow. */
function testRound(loop: Loop, round: number, extra = ''): Job {
  const { repo, o } = loop
  const id = newRunId()
  const started = new Date().toISOString()
  return runCopilot(repo, fullTask(o, id, extra), 'test', {
    model: o.model,
    label: round > 1 ? `${loop.branch} again (round ${round})` : loop.branch,
    browser: o.browser,
    outputDir: runDir(id),
    testRun: id,
    onDone: async (jobId) => {
      if (o.browser === 'terminal') closeCliSession(repo, id)
      const job = jobOutput(jobId, 0)
      const run = saveRun(
        {
          id,
          repoId: repo.id,
          repoPath: repo.path,
          repoName: repo.name,
          branch: loop.branch,
          url: o.url,
          browser: o.browser,
          round,
          ticket: loop.ticket,
          started,
        },
        job.out,
        job.status === 'stopped',
      )
      if (run.verdict === 'failed' && round <= o.rounds && job.status !== 'stopped') {
        try {
          setNext(jobId, fixRound(loop, round, reportIn(job.out) ?? '').id)
          return
        } catch {
          /* Copilot is busy here: the loop ends with this report */
        }
      }
      if (loop.app) stopJob(loop.app.id)
    },
  })
}

/** Copilot fixes what the test found, then the branch is tested again. */
function fixRound(loop: Loop, round: number, report: string): Job {
  const task = [
    'Fix the problems this test of the branch found. Change only what they need; then say what you changed.',
    'Do not commit.',
    '',
    report,
  ].join('\n')
  return runCopilot(loop.repo, task, 'safe', {
    model: loop.o.model,
    label: `Fix what the test found (round ${round})`,
    onDone: async (jobId) => {
      const fix = jobOutput(jobId, 0)
      if (fix.status === 'stopped') {
        if (loop.app) stopJob(loop.app.id)
        return
      }
      const extra = [
        '## Problems the last round found',
        '',
        'Copilot has just tried to fix these. Check them again first:',
        '',
        problemsOf(report) || report,
        '',
      ].join('\n')
      try {
        setNext(jobId, testRound(loop, round + 1, extra).id)
      } catch {
        if (loop.app) stopJob(loop.app.id)
      }
    },
  })
}

/** Starts the test (after the app, if it has to be started); remembers the choices for next time. */
export async function runBranchTest(repo: RepoRef, raw: TestOptions): Promise<Job> {
  const o: TestOptions = {
    ...raw,
    url: validUrl(raw.url),
    browser: raw.browser === 'chrome' || raw.browser === 'terminal' ? raw.browser : 'profile',
    scope: raw.scope === 'uncommitted' ? 'uncommitted' : 'branch',
    screens: (['desktop', 'mobile', 'both'] as const).includes(raw.screens) ? raw.screens : 'desktop',
    rounds: Math.max(0, Math.min(5, Math.round(Number(raw.rounds) || 0))),
  }
  if (!o.prompt.trim()) throw new GitError('Write what Copilot should test')
  if (o.start && !scriptsOf(repo).scripts.some((x) => x.name === o.start))
    throw new GitError(`There is no script “${o.start}”`)
  if (o.browser !== 'chrome' && profileInUse())
    throw new GitError('The test browser is open: close it first (the login stays), then start')
  setRepoSettings(repo.path, {
    testUrl: o.url,
    testBrowser: o.browser,
    testScope: o.scope,
    testScreens: o.screens,
    testNotes: o.notes,
    testStart: o.start,
    testRounds: o.rounds,
  })
  const branch = (await gitMaybe(repo.path, ['rev-parse', '--abbrev-ref', 'HEAD']))?.trim() || 'the branch'
  const app = await startApp(repo, o.start, o.url)
  const loop: Loop = { repo, o, branch, ticket: keyIn(branch), app }
  try {
    return testRound(loop, 1)
  } catch (e) {
    if (app) stopJob(app.id)
    throw e
  }
}

// ---- after a test -----------------------------------------------------------------------

const VERDICT_MARK: Record<string, string> = { passed: '✅ passed', failed: '❌ failed' }

/** A run's report as a comment: screenshots stay in Reef, so their lines become a note. */
async function commentBody(
  id: string,
): Promise<{ text: string; repo: RepoRef; branch: string; ticket: string | null }> {
  const { run, report } = testRun(id)
  const repo = (await listRepos()).find((r) => r.path === run.repoPath)
  if (!repo) throw new GitError(`${run.repoName} is no longer in your folders`)
  if (!report.trim()) throw new GitError('This run has no report to post')
  const body = report.replace(/!\[([^\]]*)\]\([^)]+\)/g, '_(screenshot in Reef: $1)_')
  const head = `**Test of \`${run.branch}\`**: ${VERDICT_MARK[run.verdict] ?? run.verdict} · ✅ ${run.passed} ❌ ${run.failed} · ${run.url}`
  return {
    text: `${head}\n\n${body}\n\n_Tested by GitHub Copilot from Reef._\n`,
    repo,
    branch: run.branch,
    ticket: run.ticket,
  }
}

/** Posts the report on the branch's open pull request, or on its Jira ticket. */
export async function postRun(id: string, to: 'pull' | 'jira'): Promise<{ link: string }> {
  const c = await commentBody(id)
  if (to === 'jira') {
    if (!c.ticket) throw new GitError('The branch names no ticket')
    if (!jiraReady()) throw new GitError('Connect Jira in Settings first')
    await commentText(c.ticket, c.text)
    markPosted(id, 'jira', c.ticket)
    return { link: c.ticket }
  }
  const remote = await remoteOf(c.repo)
  if (!remote) throw new GitError('This repository has no GitHub remote')
  const list = JSON.parse(
    await gh([
      'pr',
      'list',
      '--repo',
      `${remote.host}/${remote.slug}`,
      '--head',
      c.branch,
      '--state',
      'open',
      '--json',
      'number,url',
      '--limit',
      '1',
    ]),
  ) as { number: number; url: string }[]
  if (!list.length) throw new GitError(`There is no open pull request from ${c.branch}`)
  await addComment(pullRef(remote.host, remote.slug, list[0].number), c.text)
  markPosted(id, 'pull', list[0].url)
  return { link: list[0].url }
}

/**
 * Someone else's pull request in a folder of its own (test/pr-<n>, next to your copy), to test
 * it without touching your work. An existing folder is moved to the pull request's latest
 * commit when it has no changes of its own.
 */
export async function pullTestFolder(p: PullRef): Promise<{ path: string; note: string }> {
  const repo = await localCopyOf(p.repo)
  if (!repo) throw new GitError(`There is no copy of ${p.repo} in your folders`)
  return mutateRepository(repo, async () => {
    await git(repo.path, ['fetch', '--quiet', 'origin', `pull/${p.number}/head`], 120_000)
    const hash = (await git(repo.path, ['rev-parse', 'FETCH_HEAD'])).trim()
    const branch = `test/pr-${p.number}`
    const list = await git(repo.path, ['worktree', 'list', '--porcelain'])
    for (const block of list.split('\n\n')) {
      const path = /^worktree (.+)$/m.exec(block)?.[1]
      if (!path || !block.includes(`branch refs/heads/${branch}`)) continue
      if ((await git(path, ['status', '--porcelain'])).trim())
        return { path, note: `${branch} has changes of its own: it was left as it is` }
      await git(path, ['reset', '--quiet', '--hard', hash])
      return { path, note: `Updated ${branch} to the pull request’s latest commit` }
    }
    return { path: await addTask(repo, branch, hash), note: `Made ${branch} next to ${repo.name}` }
  })
}
