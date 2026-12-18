// GitHub: pull requests and their reviews, checks and conversation, issues, deployments and
// releases.
import type { FileChange } from './git.ts'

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

export interface CommitPull {
  host: string
  repo: string
  number: number
  title: string
  merged: boolean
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
