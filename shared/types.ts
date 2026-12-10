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

export interface ApiError {
  error: string
}
