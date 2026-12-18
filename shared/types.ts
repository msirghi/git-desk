// Shapes the server sends to the UI. Kept free of runtime code so both sides can import it.

export type SyncOp = 'fetch' | 'pull' | 'push'

export interface RepoSummary {
  id: string
  name: string
  path: string
  /** Current branch, or a short hash when HEAD is detached. */
  branch: string
  detached: boolean
  /** Branch the work will go into: origin's default branch. */
  base: string
  upstream: string | null
  ahead: number
  behind: number
  /** On a branch other than the base: commits on origin's base that this branch doesn't have yet. */
  baseBehind?: number
  /** Files that differ from HEAD (staged, unstaged or untracked). */
  changed: number
  /** Changed files not yet marked as viewed. */
  toReview: number
  /** ISO time of the last fetch, from .git/FETCH_HEAD. */
  lastFetched: string | null
  /** Lines added / removed across all uncommitted changes. */
  added: number
  removed: number
  /** origin as "owner/name" (lower case), when it has one. */
  remote: string | null
  /** origin's host (github.com or an Enterprise host), when it has one. */
  remoteHost?: string | null
  /** When the oldest uncommitted change was made (ISO), if any. */
  changedSince?: string | null
  /** A linked worktree: the id of the repository it belongs to. */
  worktreeOf?: string
  error?: string
}

export type LineType = 'ctx' | 'add' | 'del'
export interface DiffLine {
  type: LineType
  oldNo?: number
  newNo?: number
  text: string
}
export interface Hunk {
  header: string
  lines: DiffLine[]
}
export type FileStatus = 'modified' | 'added' | 'deleted' | 'renamed'
export interface FileChange {
  path: string
  oldPath?: string
  status: FileStatus
  additions: number
  deletions: number
  hunks: Hunk[]
  binary: boolean
  /** An untracked folder git lists as a whole (often a nested repository): no diff. */
  directory?: boolean
  /** Diff was cut to keep the page fast. */
  truncated: boolean
  /** Fingerprint of this exact diff: "viewed" resets when the diff changes. */
  key: string
  reviewed: boolean
  /** When the file on disk last changed (ISO), for uncommitted changes; none for a deleted file. */
  modifiedAt?: string
  /** Was marked viewed, but the diff has changed since. */
  changedSinceReview?: boolean
  /** With "hide whitespace" on: nothing left but spacing changes. */
  whitespaceOnly?: boolean
}

export interface RebaseStep {
  hash: string
  action: 'pick' | 'reword' | 'squash' | 'fixup' | 'drop'
  /** New message, for reword. */
  message?: string
}

export interface Commit {
  hash: string
  parents: string[]
  message: string
  author: string
  /** ISO time. */
  date: string
  refs: string[]
}

export interface CommitDetail {
  hash: string
  /** Full message: subject, blank line, body. */
  message: string
  parents: string[]
  /** Changes against the first parent (for a merge: what the merge brought in). */
  files: FileChange[]
}

export interface CommitHit {
  repoId: string
  repoName: string
  commit: Commit
}

export interface Stash {
  index: number
  message: string
  date: string
}

export interface Worktree {
  path: string
  branch: string | null
  head: string
  current: boolean
  /** Set when the worktree is one of the repositories Reef shows. */
  repoId?: string
}

/** The open pull request from a repository's current branch. */
export interface BranchPull {
  host: string
  repo: string
  number: number
  title: string
  draft: boolean
  review: 'approved' | 'changes' | 'required' | null
}

export interface PullRequest {
  host: string
  /** "owner/name" as GitHub spells it. */
  repo: string
  number: number
  title: string
  url: string
  author: string
  draft: boolean
  createdAt: string
  updatedAt: string
  additions: number
  deletions: number
  changedFiles: number
  headRef: string
  baseRef: string
  headSha: string
  checks: 'success' | 'failure' | 'pending' | null
  review: 'approved' | 'changes' | 'required' | null
  conflict: boolean
  comments: number
  /** Review threads nobody resolved yet. */
  unresolved: number
  /** Comments of every kind, and who wrote the newest: to notice a new one. */
  talk: number
  lastBy: string | null
  localRepoId?: string
}

export interface PullLists {
  login: string
  /** Waiting for your review. */
  reviewRequested: PullRequest[]
  /** You reviewed them; still open. */
  reviewed: PullRequest[]
  mine: PullRequest[]
  fetchedAt: string
}

export interface PullComment {
  id: number
  path: string
  line: number
  /** First line, when the comment is on several lines. */
  startLine?: number
  side: 'LEFT' | 'RIGHT'
  body: string
  author: string
  createdAt: string
  replyTo?: number
  /** On the first comment of a thread: the thread, to reply to and resolve. */
  threadId?: string
  resolved?: boolean
}

export interface PullThreadInfo {
  id: string
  resolved: boolean
  rootId: number
}

export interface CheckRun {
  id: number
  name: string
  state: 'success' | 'failure' | 'pending'
  conclusion: string | null
  url: string
  /** A GitHub Actions job: its log can be read here. */
  hasLog: boolean
}

export interface PullDetail {
  title: string
  body: string
  url: string
  author: string
  headSha: string
  headRef: string
  baseRef: string
  state: 'open' | 'closed' | 'merged'
  files: FileChange[]
  comments: PullComment[]
  checks: CheckRun[]
  mergeable: boolean | null
  baseSha: string
  /** The commit your last review was on, when you reviewed it. */
  myReviewSha: string | null
  reviewers: Reviewer[]
  labels: Label[]
  draft: boolean
  localRepoId?: string
}

export interface Reviewer {
  login: string
  state: 'requested' | 'approved' | 'changes' | 'commented'
}

export interface Label {
  name: string
  color: string
}

export interface PullCommit {
  sha: string
  message: string
  author: string
  date: string
}

export interface Checkpoint {
  hash: string
  /** When it was set. */
  at: string
}

export interface DraftComment {
  path: string
  line: number
  side: 'LEFT' | 'RIGHT'
  body: string
}

export interface ReviewDraft {
  event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT'
  body: string
  commitId: string
  comments: DraftComment[]
}

export interface Branch {
  name: string
  /** A branch only on the remote (no local branch tracks it). */
  remote: boolean
  current: boolean
  upstream: string | null
  ahead: number
  behind: number
  /** Its upstream was deleted on the remote (usually: the pull request was merged). */
  gone: boolean
  date: string
  subject: string
  /** Already merged into the base branch: safe to delete. */
  merged: boolean
  base: boolean
}

export interface PullDefaults {
  branch: string
  base: string
  title: string
  body: string
  /** Commits on this branch that the base doesn't have. */
  commits: number
  pushed: boolean
  remote: string | null
}

export interface LastCommit {
  hash: string
  message: string
  /** Already on a remote branch: changing it rewrites shared history. */
  pushed: boolean
  merge: boolean
  root: boolean
}

export interface ConflictState {
  op: 'merge' | 'rebase' | 'cherry-pick' | 'revert' | null
  /** Conflicted files and their text with the markers (null when it can't be read). */
  files: { path: string; text: string | null }[]
}

export interface ProjectScripts {
  /** pnpm, yarn, bun or npm; null without a package.json. */
  runner: string | null
  scripts: { name: string; command: string }[]
}

export interface Job {
  id: string
  repoId: string
  script: string
  /** A project script, or a task given to Copilot CLI. */
  kind?: 'script' | 'copilot'
  prompt?: string
  /** A Copilot run that tests the branch: its output ends with a report. */
  test?: boolean
  /** The saved test run this job writes (its report and screenshots). */
  testRun?: string
  /** The run that follows this one (fix and test again): watch it next. */
  next?: string
  status: 'running' | 'ok' | 'failed' | 'stopped'
  code: number | null
  started: string
  ended?: string
  /** Characters of output so far (ask for more from here). */
  offset: number
  out: string
}

export interface CommitPull {
  host: string
  repo: string
  number: number
  title: string
  merged: boolean
}

export interface BlameLine {
  /** Empty for lines not committed yet. */
  hash: string
  author: string
  time: string
  summary: string
  text: string
}

export type EditorId = 'webstorm' | 'idea' | 'vscode' | 'cursor' | 'zed' | 'system'

/** Where a review's files come from, to load whole files (lines around a change, blame). */
export type FileSource =
  | { kind: 'local'; repoId: string; rev?: string; baseRev?: string }
  | { kind: 'pull'; host: string; repo: string; sha: string; baseSha?: string; localRepoId?: string }

export interface ApiError {
  error: string
}

/** One move of HEAD: commit, rebase, reset, checkout… */
export interface ReflogEntry {
  hash: string
  /** HEAD@{n} */
  ref: string
  action: string
  message: string
  date: string
}

/** A copy of the files Reef took while you (or an agent) worked. */
/** One matching line in a repository's files. */
export interface GrepHit {
  path: string
  line: number
  column: number
  text: string
}

export interface CodeHit {
  repoId: string
  repoName: string
  path: string
  line: number
  text: string
}

export interface MergePreview {
  /** origin/main, or main without a remote. */
  base: string
  branch: string
  /** The branch is the base itself: nothing to preview. */
  onBase: boolean
  /** Where the branch left the base (the merge base), when they share history. */
  fork: string | null
  /** Commits here that the base doesn't have, and the other way round. */
  ahead: number
  behind: number
  /** Files this branch changed since it left the base, uncommitted ones included. */
  mine: string[]
  /** Files the base changed since then. */
  theirs: string[]
  /** Changed on both sides. */
  both: string[]
  /** Files a merge of the commits would stop on; null when git can't tell. */
  conflicts: string[] | null
}

export interface MarkdownFile {
  path: string
  /** Last changed (ISO). */
  mtime: string
  size: number
  /** Not in git: ignored or kept beside the code (TASK.md, REVIEW_NOTES.md…). */
  ignored: boolean
}

export interface Snapshot {
  hash: string
  at: string
  files: number
}

export interface Tag {
  name: string
  hash: string
  date: string
  subject: string
  annotated: boolean
  /** On origin too (as last fetched). */
  pushed: boolean
}

export interface BisectState {
  active: boolean
  /** The commit to test now (checked out). */
  current: Commit | null
  good: string[]
  bad: string | null
  /** About how many steps are left. */
  steps: number
  /** Found: the first bad commit. */
  found: Commit | null
  log: string
}

export interface ConversationComment {
  id: number
  author: string
  body: string
  createdAt: string
}

export interface Issue {
  host: string
  repo: string
  number: number
  title: string
  url: string
  labels: string[]
  updatedAt: string
}

export interface CleanupRepo {
  repoId: string
  name: string
  merged: string[]
  /** Task folders (worktrees) whose work is finished. */
  worktrees: FinishedWorktree[]
}

export interface FinishedWorktree {
  path: string
  branch: string
  /** merged into the base, deleted on the remote, or its Jira issue is done */
  why: 'merged' | 'gone' | 'done'
  /** Uncommitted files in it: such a folder is kept. */
  dirty: number
}

export interface RepoSettings {
  /** Script that must pass before Reef pushes. */
  prePush?: string
  /** Scripts the Checks button runs before you commit (lint, test, typecheck…). */
  checks?: string[]
  /** Where the app runs while you work, for testing the branch in a browser. */
  testUrl?: string
  testBrowser?: TestBrowser
  testScope?: TestScope
  testScreens?: TestScreens
  testNotes?: string
  testStart?: string
  testRounds?: number
  testEnvs?: TestEnv[]
}

export type CommitStyle = {
  conventional: boolean
  types: string[]
  /** The ticket goes in the scope, "feat(PROJ-123): …" (else after the colon). */
  keyInScope: boolean
  /** Ticket projects seen in recent messages ("PROJ"): to find the ticket in a branch name. */
  keyProjects: string[]
}

// ---- Jira ---------------------------------------------------------------------------------

/** Where an issue moves when you start it, open its pull request, merge it. Empty: it stays. */
export interface JiraMoves {
  start: string
  pull: string
  merge: string
}

export interface JiraSettings {
  /** https://your-team.atlassian.net */
  site: string
  email: string
  /** A token is saved (never sent back to the page). */
  hasToken: boolean
  /** Where it is kept: the system's keychain, or Reef's own file. */
  tokenIn: 'keychain' | 'secret-service' | 'file' | null
  /** A token with scopes (Jira only), used through Atlassian's API address. */
  scoped: boolean
  moves: JiraMoves
  /** New branch names: {key} and {slug} (the summary, in-words-like-this). */
  branchFormat: string
  /** Put the issue key in front of commit messages on its branch. */
  commitKey: boolean
  /** Project keys seen so far: "PROJ-123" in a branch name counts only for these. */
  projects: string[]
}

export interface JiraStatus {
  name: string
  /** new | indeterminate | done */
  category: 'new' | 'indeterminate' | 'done'
}

export interface JiraIssue {
  key: string
  summary: string
  status: JiraStatus
  type: string
  priority: string | null
  assignee: string | null
  updated: string
  url: string
}

export interface JiraIssueDetail extends JiraIssue {
  /** Description as HTML, as Jira renders it. */
  html: string
  /** The issue as Markdown, ready for an agent: summary, link, description. */
  text: string
  labels: string[]
  parent: { key: string; summary: string } | null
  transitions: { id: string; name: string; to: string }[]
  subtasks: JiraRef[]
  /** Linked issues: "blocks", "is blocked by", "relates to"… */
  related: { relation: string; issue: JiraRef }[]
}

/** Another issue, as a subtask or a link shows it. */
export interface JiraRef {
  key: string
  summary: string
  status: JiraStatus
  type: string
}

/** Something to do: written here, picked from a TODO in the code, or a note from a review. */
export interface Todo {
  id: string
  text: string
  done: boolean
  createdAt: string
  doneAt?: string
  /** The Jira issue made from it. */
  issueKey?: string
  /** Where in the code it came from. */
  source?: { repoId: string; repoName: string; path: string; line: number }
}

/** A TODO / FIXME / HACK comment added on the current branch or in uncommitted changes. */
export interface CodeTodo {
  repoId: string
  repoName: string
  branch: string
  path: string
  line: number
  text: string
}

/** Where an issue's work is: branches with its key, pull requests mentioning it. */
export interface JiraLinks {
  branches: { repoId: string; repoName: string; branch: string; current: boolean }[]
  pulls: { host: string; repo: string; number: number; title: string; draft: boolean; mine: boolean }[]
}

export interface JiraStarted {
  branch: string
  repoId: string
  /** The worktree's folder, when the task got its own. */
  folder?: string
  /** What happened in Jira ("Moved to In Progress", or why not). */
  jira: string
}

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

/** Everything about one ticket (PROJ-123) in one repository. */
export interface TicketRepo {
  repoId: string
  repoName: string
  /** The branch checked out now. */
  current: string
  branches: { name: string; remote: boolean; date: string }[]
  commits: { hash: string; subject: string; author: string; date: string }[]
  pulls: {
    host: string
    repo: string
    number: number
    title: string
    state: string
    draft: boolean
    headRef: string
    url: string
  }[]
  /** GitHub could not be asked (gh missing or signed out). */
  pullsError?: string
}

export interface TicketResult {
  key: string
  repos: TicketRepo[]
}

export interface ImpactFile {
  path: string
  /** Files that import it; sure: the import was resolved to this file, not only by its name. */
  importers: { path: string; line: number; sure: boolean }[]
}

export interface Impact {
  files: ImpactFile[]
  /** Tests for these files: the ones importing them, or named after them. */
  tests: string[]
  /** Tests one step further: they import a file that imports a changed one. */
  indirect: string[]
  /** How the tests would run, or null without a test script. */
  command: string | null
  /** Files of a kind not looked into (only JavaScript and TypeScript are). */
  skipped: string[]
}

/** A shell running in a repository's folder, shown in the app. */
export interface TerminalInfo {
  id: string
  repoId: string
  /** The shell's name, numbered after the first: "zsh", "zsh 2". */
  title: string
  started: string
}

/** How a GitHub deployment ended (or where it is). */
export type DeployState = 'success' | 'failure' | 'pending' | 'inactive'

export interface Deployment {
  sha: string
  /** Branch or tag it was made from. */
  ref: string | null
  /** First line of the commit message, when GitHub still has the commit. */
  title: string | null
  at: string
  by: string | null
  state: DeployState
  /** The address of what was deployed (environment_url), if the workflow set it. */
  url: string | null
  /** The run that deployed it. */
  logUrl: string | null
}

export interface EnvDeploys {
  name: string
  /** What runs there now: the newest deployment that succeeded. */
  current: Deployment | null
  /** A newer deployment that did not succeed (yet): running, waiting or failed. */
  latest: Deployment | null
  /** Commits on `against` after the deployed commit (null: the commit is not in the local copy). */
  behind: number | null
  /** The branch it is compared with: the one it was deployed from, else origin's base. */
  against: string
  /** The latest deployments to this environment, newest first (the current one included). */
  history: Deployment[]
}

export interface RepoDeploys {
  repoId: string
  name: string
  host: string
  /** "owner/name" as GitHub writes it. */
  repo: string
  url: string
  base: string
  envs: EnvDeploys[]
  error?: string
}

/** One release on GitHub, for the changelog in Settings. */
export interface ReleaseNote {
  /** Without the v: "0.47.0". */
  version: string
  /** When it was published (ISO). */
  date: string
  /** What changed, as Markdown: one item per change, with its longer description under it. */
  body: string
  url: string
}
