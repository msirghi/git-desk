// What a test of the branch covers: the changes since the base, the ticket, what imports the
// changed files, and the task for the agent made from them.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BranchTest, TestScope } from '../../shared/types/index.ts'
import { scriptsOf } from '../scripts/index.ts'
import { REPORT_END, REPORT_START, lastFailed, problemsOf } from './testRuns.ts'
import { GitError, git, gitMaybe } from '../git/index.ts'
import { impactOf } from '../files/index.ts'
import { jiraIssue, jiraReady, keyIn } from '../jira/index.ts'
import { baseBranch } from '../repos/index.ts'
import type { RepoRef } from '../git/index.ts'
import { repoSettings } from '../storage/index.ts'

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

export function validUrl(raw: string): string {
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
