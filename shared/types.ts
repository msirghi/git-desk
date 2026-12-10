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
  /** Was marked viewed, but the diff has changed since. */
  changedSinceReview?: boolean
  /** With "hide whitespace" on: nothing left but spacing changes. */
  whitespaceOnly?: boolean
}

export interface Commit {
  hash: string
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
  /** Set when the worktree is one of the repositories Git Desk shows. */
  repoId?: string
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
  side: 'LEFT' | 'RIGHT'
  body: string
  author: string
  createdAt: string
  replyTo?: number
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
  localRepoId?: string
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

export interface ApiError {
  error: string
}
