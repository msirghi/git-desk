// What Git holds: diffs, commits, branches, tags, stashes, worktrees, and the states a
// repository can be in (a conflict, a bisect).

export type SyncOp = 'fetch' | 'pull' | 'push'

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

export interface BlameLine {
  /** Empty for lines not committed yet. */
  hash: string
  author: string
  time: string
  summary: string
  text: string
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

export interface Checkpoint {
  hash: string
  /** When it was set. */
  at: string
}

export interface Snapshot {
  hash: string
  at: string
  files: number
}
