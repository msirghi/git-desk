// A repository as Reef shows it: its summary and settings, its scripts and their jobs, files,
// search, impact and to-dos.
import type { TestBrowser, TestEnv, TestScope, TestScreens } from './copilot.ts'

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

/** Where a review's files come from, to load whole files (lines around a change, blame). */
export type FileSource =
  | { kind: 'local'; repoId: string; rev?: string; baseRev?: string }
  | { kind: 'pull'; host: string; repo: string; sha: string; baseSha?: string; localRepoId?: string }

export interface MarkdownFile {
  path: string
  /** Last changed (ISO). */
  mtime: string
  size: number
  /** Not in git: ignored or kept beside the code (TASK.md, REVIEW_NOTES.md…). */
  ignored: boolean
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
