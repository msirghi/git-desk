// Copilot: what it is set to, and testing a branch with it.

export interface CopilotInfo {
  /** The Copilot CLI's version, or null when it is not installed. */
  version: string | null
  /** Instruction files Copilot reads in this repository. */
  rules: string[]
}

export type CopilotMode = 'safe' | 'edit' | 'all' | 'test'

/**
 * The browser a branch test uses: Reef's own test browser (a Chrome profile kept between
 * runs, so a login stays) or your Chrome, through the Playwright Extension; 'terminal' is the
 * test browser driven by Playwright's command line, for where MCP servers are not allowed.
 */
export type TestBrowser = 'profile' | 'chrome' | 'terminal'

/** What a test covers: everything the branch changed, or only what is not committed yet. */
export type TestScope = 'branch' | 'uncommitted'

/** Which screen sizes a branch test checks. */
export type TestScreens = 'desktop' | 'mobile' | 'both'

export type TestVerdict = 'passed' | 'failed' | 'could not test' | 'no report' | 'stopped'

/** A place the app runs: Local, Dev, Staging… */
export interface TestEnv {
  name: string
  url: string
}

/** A finished branch test, kept on disk with its report and screenshots. */
export interface TestRun {
  id: string
  repoId: string
  repoPath: string
  repoName: string
  branch: string
  url: string
  browser: TestBrowser
  /** 1 for a plain test; 2, 3… when testing again after a fix. */
  round: number
  ticket: string | null
  started: string
  ended: string
  verdict: TestVerdict
  passed: number
  failed: number
  /** Screenshot files, served from the run. */
  shots: string[]
  /** Where the report was posted. */
  posted: { pull?: string; jira?: string }
}

/** How to run a branch test: what the dialog sends. */
export interface TestOptions {
  prompt: string
  url: string
  browser: TestBrowser
  scope?: TestScope
  screens: TestScreens
  /** Your own instructions, added to every test of this repository. */
  notes: string
  /** A script to start the app with when it does not answer ('' = do not). */
  start: string
  /** Fix and test again until it passes, this many rounds at most (0 = no). */
  rounds: number
  model?: string
}

/** What a test of the branch checked out now would look at, and the task for the agent. */
export interface BranchTest {
  branch: string
  base: string
  /** Where the branch left the base. */
  mergeBase: string | null
  files: { path: string; status: string }[]
  commits: string[]
  ticket: { key: string; summary: string; url: string } | null
  /** Why the ticket is not there, when a key was found but it could not be read. */
  ticketError?: string
  /** Where the app runs, for the browser. */
  url: string
  /** Whether files and the task cover the whole branch or only the uncommitted changes. */
  scope: TestScope
  browser: TestBrowser
  screens: TestScreens
  notes: string
  start: string
  rounds: number
  envs: TestEnv[]
  /** The project's scripts, to start the app with. */
  scripts: string[]
  /** The last test of this branch, when it found problems (they are in the task). */
  lastFailed: { id: string; failed: number; ended: string } | null
  prompt: string
}
