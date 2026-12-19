import type {
  ReleaseNote,
  BranchTest,
  TestOptions,
  TestScope,
  TestRun,
  BisectState,
  CodeTodo,
  Todo,
  CleanupRepo,
  CommitStyle,
  ConversationComment,
  Issue,
  RepoDeploys,
  ReflogEntry,
  RepoSettings,
  CodeHit,
  GrepHit,
  BranchPull,
  CommitPull,
  MarkdownFile,
  MergePreview,
  Snapshot,
  Tag,
  BlameLine,
  Label,
  RebaseStep,
  Job,
  CopilotInfo,
  TicketResult,
  Impact,
  CopilotMode,
  ProjectScripts,
  TerminalInfo,
  Checkpoint,
  PullCommit,
  ConflictState,
  LastCommit,
  Branch,
  PullDefaults,
  EditorId,
  FileSource,
  Commit,
  CommitDetail,
  CommitHit,
  FileChange,
  PullDetail,
  PullLists,
  PullRequest,
  RepoSummary,
  ReviewDraft,
  Stash,
  SyncOp,
  Worktree,
} from '../../../shared/types/index.ts'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// The signal of the useApi request being started, if any (see withSignal).
let ambient: AbortSignal | undefined

/**
 * Runs `request` so that the server calls it starts right away are cancelled by `signal`.
 * Only calls made before the first `await` inside `request` take the signal; a later one
 * still runs, and useApi drops its answer.
 */
export function withSignal<T>(signal: AbortSignal, request: () => T): T {
  const outer = ambient
  ambient = signal
  try {
    return request()
  } finally {
    ambient = outer
  }
}

export async function call<T>(path: string, init?: { body: unknown }): Promise<T> {
  const signal = ambient // read before the first await: the caller's, not a later one's
  const res = await fetch(path, {
    signal,
    method: init ? 'POST' : 'GET',
    credentials: 'same-origin',
    headers: init ? { 'content-type': 'application/json', 'x-git-desk': '1' } : undefined,
    body: init ? JSON.stringify(init.body) : undefined,
  })
  const data: unknown = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = (data as { error?: string }).error ?? `Request failed (${res.status})`
    throw new ApiError(res.status, msg)
  }
  return data as T
}

const repo = (id: string) => `/api/repos/${id}`
const qs = (o: Record<string, string>) => new URLSearchParams(o).toString()

export interface ReleaseInfo {
  current: string
  latest: string | null
  updateAvailable: boolean
  canUpdate: boolean
  /** How this Reef was installed: npm installs new versions with npm. */
  channel: 'npm' | 'archive' | 'source'
}

export type TodoOp =
  | { op: 'add'; text: string; source?: Todo['source']; issueKey?: string }
  | { op: 'update'; id: string; text?: string; done?: boolean }
  | { op: 'remove'; id: string }
  | { op: 'clear-done' }
  | { op: 'move'; id: string; before: string | null }

export const api = {
  todos: () => call<Todo[]>('/api/todos'),
  todo: (o: TodoOp) => call<Todo[]>('/api/todos', { body: o }),
  codeTodos: () => call<CodeTodo[]>('/api/code-todos'),
  release: (check = false) => call<ReleaseInfo>(`/api/version${check ? '?check' : ''}`),
  update: () => call<{ version: string }>('/api/update', { body: {} }),
  releases: (refresh = false) => call<ReleaseNote[]>(`/api/releases${refresh ? '?refresh' : ''}`),
  repos: () => call<RepoSummary[]>('/api/repos'),
  repoSummary: (id: string) => call<RepoSummary>(`${repo(id)}/summary`),
  config: () => call<{ roots: string[]; fetchEvery: number; snapshotEvery: number }>('/api/config'),
  setSnapshotEvery: (minutes: number) =>
    call<{ snapshotEvery: number }>('/api/config/snapshots', { body: { minutes } }),
  issues: () => call<Issue[]>('/api/issues'),
  deployments: (refresh = false) => call<RepoDeploys[]>(`/api/deployments${refresh ? '?refresh' : ''}`),
  repoDeployments: (repoId: string, refresh = false) =>
    call<RepoDeploys>(`/api/deployments?repo=${encodeURIComponent(repoId)}${refresh ? '&refresh' : ''}`),
  createIssue: (o: { host: string; repo: string; title: string; body: string }) =>
    call<{ url: string }>('/api/issues', { body: o }),
  cleanup: () => call<CleanupRepo[]>('/api/cleanup'),
  runCleanup: (repoIds: string[], worktrees: Record<string, string[]> = {}) =>
    call<{ deleted: Record<string, string[]>; removed: Record<string, string[]> }>('/api/cleanup', {
      body: { repoIds, worktrees },
    }),
  reflog: (id: string) => call<ReflogEntry[]>(`${repo(id)}/reflog`),
  restore: (id: string, hash: string) => call<RepoSummary>(`${repo(id)}/restore`, { body: { hash } }),
  snapshots: (id: string) => call<Snapshot[]>(`${repo(id)}/snapshots`),
  markdown: (id: string) => call<MarkdownFile[]>(`${repo(id)}/markdown`),
  mergePreview: (id: string) => call<MergePreview>(`${repo(id)}/merge-preview`),
  takeSnapshot: (id: string) => call<{ snapshot: Snapshot | null }>(`${repo(id)}/snapshot`, { body: {} }),
  snapshotDiff: (id: string, hash: string) => call<FileChange[]>(`${repo(id)}/snapshot-diff?${qs({ hash })}`),
  snapshotStep: (id: string, hash: string) => call<FileChange[]>(`${repo(id)}/snapshot-step?${qs({ hash })}`),
  undoStep: (id: string, hash: string) => call<RepoSummary>(`${repo(id)}/snapshot-undo`, { body: { hash } }),
  restoreFromSnapshot: (id: string, hash: string, path: string) =>
    call<RepoSummary>(`${repo(id)}/snapshot-restore`, { body: { hash, path } }),
  discardHunk: (id: string, path: string, header: string) =>
    call<RepoSummary>(`${repo(id)}/discard-hunk`, { body: { path, header } }),
  saveFile: (id: string, path: string, text: string) =>
    call<RepoSummary>(`${repo(id)}/save-file`, { body: { path, text } }),
  addTask: (id: string, branch: string, from = '') =>
    call<{ path: string }>(`${repo(id)}/task-add`, { body: { branch, from } }),
  removeTask: (id: string, path: string, force = false) =>
    call<RepoSummary>(`${repo(id)}/task-remove`, { body: { path, force } }),
  tags: (id: string) => call<Tag[]>(`${repo(id)}/tags`),
  createTag: (id: string, name: string, hash: string, message: string) =>
    call<RepoSummary>(`${repo(id)}/tag-create`, { body: { name, hash, message } }),
  pushTag: (id: string, name: string) => call<RepoSummary>(`${repo(id)}/tag-push`, { body: { name } }),
  deleteTag: (id: string, name: string, remote: boolean) =>
    call<RepoSummary>(`${repo(id)}/tag-delete`, { body: { name, remote } }),
  bisect: (id: string) => call<BisectState>(`${repo(id)}/bisect`),
  bisectStep: (
    id: string,
    b: { op: 'start' | 'good' | 'bad' | 'skip' | 'reset' | 'run'; good?: string; bad?: string; script?: string },
  ) => call<BisectState>(`${repo(id)}/bisect`, { body: b }),
  commitStyle: (id: string) => call<CommitStyle>(`${repo(id)}/commit-style`),
  repoSettings: (id: string) => call<RepoSettings>(`${repo(id)}/settings`),
  setRepoSettings: (id: string, s: RepoSettings) => call<RepoSettings>(`${repo(id)}/settings`, { body: s }),
  conversation: (p: PullKey) => call<ConversationComment[]>(`/api/pull/conversation?${pq(p)}`),
  addComment: (p: PullKey, body: string) => call<{ ok: true }>('/api/pull/comment', { body: { ...pk(p), body } }),
  describe: (p: PullKey, title: string, body: string) =>
    call<{ ok: true }>('/api/pull/describe', { body: { ...pk(p), title, body } }),
  pullState: (p: PullKey, to: 'ready' | 'draft' | 'close' | 'reopen') =>
    call<{ ok: true }>('/api/pull/state', { body: { ...pk(p), to } }),
  rerun: (p: PullKey, jobs: number[]) => call<{ runs: number }>('/api/pull/rerun', { body: { ...pk(p), jobs } }),
  autostart: () => call<{ supported: boolean; on: boolean }>('/api/autostart'),
  setAutostart: (on: boolean) => call<{ supported: boolean; on: boolean }>('/api/autostart', { body: { on } }),
  setFetchEvery: (minutes: number) => call<{ fetchEvery: number }>('/api/config/fetch', { body: { minutes } }),
  addRoot: (path: string) =>
    call<{ roots: string[]; added: string; found: number }>('/api/config/roots', { body: { path } }),
  pickFolder: () => call<{ path: string | null }>('/api/folders/pick', { body: {} }),
  folders: () => call<{ path: string; repos: number }[]>('/api/folders'),
  folderSuggestions: () => call<{ path: string; repos: number }[]>('/api/folders/suggestions'),
  removeRoot: (path: string) => call<{ roots: string[] }>('/api/config/roots', { body: { path, remove: true } }),
  search: (q: string) => call<CommitHit[]>(`/api/search?q=${encodeURIComponent(q)}`),
  ticket: (key: string) => call<TicketResult>(`/api/ticket?key=${encodeURIComponent(key)}`),
  impact: (id: string, paths: string[]) => call<Impact>(`${repo(id)}/impact`, { body: { paths } }),
  runTests: (id: string, tests: string[]) => call<Job[]>(`${repo(id)}/run-tests`, { body: { tests } }),
  codeSearch: (q: string) => call<CodeHit[]>(`/api/code-search?q=${encodeURIComponent(q)}`),
  changes: (id: string) => call<FileChange[]>(`${repo(id)}/changes`),
  commits: (id: string, q = '', all = false) =>
    call<Commit[]>(`${repo(id)}/commits?q=${encodeURIComponent(q)}${all ? '&all=1' : ''}`),
  commit: (id: string, hash: string) => call<CommitDetail>(`${repo(id)}/commits/${hash}`),
  sync: (id: string, op: SyncOp) => call<RepoSummary>(`${repo(id)}/sync`, { body: { op } }),
  branch: (id: string, name: string, hash: string) => call<RepoSummary>(`${repo(id)}/branch`, { body: { name, hash } }),
  reviewed: (id: string, path: string, key: string, value: boolean) =>
    call<{ ok: true }>(`${repo(id)}/reviewed`, { body: { path, key, value } }),
  commitFiles: (
    id: string,
    c: { message: string; paths: string[]; hunks: Record<string, string[]>; amend: boolean; push: boolean },
  ) => call<{ hash: string; summary: RepoSummary }>(`${repo(id)}/commit`, { body: c }),
  checkpoint: (id: string) => call<{ checkpoint: Checkpoint | null }>(`${repo(id)}/checkpoint`),
  setCheckpoint: (id: string, clear = false) =>
    call<{ checkpoint: Checkpoint | null }>(`${repo(id)}/checkpoint`, { body: { clear } }),
  sinceCheckpoint: (id: string) => call<FileChange[]>(`${repo(id)}/since-checkpoint`),
  scripts: (id: string) => call<ProjectScripts>(`${repo(id)}/scripts`),
  terminals: (repoId: string) =>
    call<{ supported: boolean; terminals: TerminalInfo[] }>(`/api/terminals?${qs({ repo: repoId })}`),
  openTerminal: (repoId: string, cols: number, rows: number, run?: 'copilot') =>
    call<TerminalInfo>('/api/terminals', { body: { op: 'open', repoId, cols, rows, run } }),
  terminalTicket: (id: string) => call<{ ticket: string }>('/api/terminals', { body: { op: 'ticket', id } }),
  closeTerminal: (id: string) => call<{ ok: true }>('/api/terminals', { body: { op: 'close', id } }),
  jobs: (id: string) => call<Job[]>(`${repo(id)}/jobs`),
  run: (id: string, script: string) => call<Job>(`${repo(id)}/run`, { body: { script } }),
  job: (jobId: string, from: number) => call<Job>(`/api/jobs/${jobId}?from=${from}`),
  agents: () => call<Job[]>('/api/agents'),
  copilot: (id: string) => call<CopilotInfo>(`${repo(id)}/copilot`),
  runCopilot: (id: string, b: { prompt: string; mode: CopilotMode; resume: boolean; model: string }) =>
    call<Job>(`${repo(id)}/copilot-run`, { body: b }),
  branchTest: (id: string, scope?: TestScope) =>
    call<BranchTest>(`${repo(id)}/branch-test${scope ? `?scope=${scope}` : ''}`),
  runBranchTest: (id: string, b: TestOptions) => call<Job>(`${repo(id)}/branch-test`, { body: b }),
  testRuns: (id: string) => call<TestRun[]>(`${repo(id)}/test-runs`),
  testRun: (runId: string) =>
    call<{ run: TestRun; report: string; previous: TestRun | null }>(`/api/test-runs/${runId}`),
  postTestRun: (runId: string, to: 'pull' | 'jira') =>
    call<{ link: string }>(`/api/test-runs/${runId}/post`, { body: { to } }),
  openTestBrowser: (id: string, url: string) => call<{ ok: true }>(`${repo(id)}/test-browser`, { body: { url } }),
  copilotTerminal: (id: string) => call<{ ok: true }>(`${repo(id)}/copilot-terminal`, { body: {} }),
  stopJob: (jobId: string) => call<{ ok: true }>(`/api/jobs/${jobId}/stop`, { body: {} }),
  notesFile: (id: string, text: string) => call<{ file: string }>(`${repo(id)}/notes-file`, { body: { text } }),
  reviewFile: (id: string, text: string) => call<{ file: string }>(`${repo(id)}/review-file`, { body: { text } }),
  applySuggestion: (id: string, o: { path: string; startLine: number; line: number; text: string; branch: string }) =>
    call<RepoSummary>(`${repo(id)}/apply-suggestion`, { body: o }),
  lastCommit: (id: string) => call<LastCommit | null>(`${repo(id)}/last-commit`),
  undoCommit: (id: string) => call<RepoSummary>(`${repo(id)}/undo-commit`, { body: {} }),
  conflicts: (id: string) => call<ConflictState>(`${repo(id)}/conflicts`),
  resolve: (id: string, path: string, text?: string) =>
    call<RepoSummary>(`${repo(id)}/resolve`, { body: { path, text } }),
  mergeOp: (id: string, how: 'continue' | 'abort') => call<RepoSummary>(`${repo(id)}/merge-op`, { body: { how } }),
  discard: (id: string, path: string) => call<RepoSummary>(`${repo(id)}/discard`, { body: { path } }),
  compare: (id: string, from: string, to: string) =>
    call<FileChange[]>(`${repo(id)}/compare?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  stashes: (id: string) => call<Stash[]>(`${repo(id)}/stashes`),
  stashDiff: (id: string, index: number) => call<FileChange[]>(`${repo(id)}/stashes/${index}`),
  cherryPick: (id: string, hash: string) =>
    call<{ conflicts: boolean; summary: RepoSummary }>(`${repo(id)}/cherry-pick`, { body: { hash } }),
  revert: (id: string, hash: string) =>
    call<{ conflicts: boolean; summary: RepoSummary }>(`${repo(id)}/revert`, { body: { hash } }),
  stashCreate: (id: string, o: { message: string; untracked: boolean; paths: string[] }) =>
    call<RepoSummary>(`${repo(id)}/stash-create`, { body: o }),
  rebase: (id: string, base: string | null, steps: RebaseStep[]) =>
    call<{ conflicts: boolean; summary: RepoSummary }>(`${repo(id)}/rebase`, { body: { base, steps } }),
  stash: (id: string, index: number, action: 'apply' | 'pop' | 'drop') =>
    call<RepoSummary>(`${repo(id)}/stash`, { body: { index, action } }),
  worktrees: (id: string) => call<Worktree[]>(`${repo(id)}/worktrees`),
  compareFolders: (id: string, path: string) =>
    call<{ from: string; to: string; files: FileChange[] }>(`${repo(id)}/compare-folders`, { body: { path } }),
  takeFile: (id: string, commit: string, path: string) =>
    call<RepoSummary>(`${repo(id)}/take-file`, { body: { commit, path } }),
  fileText: (src: FileSource, path: string) =>
    call<{ text: string }>(
      src.kind === 'local'
        ? `${repo(src.repoId)}/file?${qs({ path, rev: src.rev ?? '' })}`
        : `/api/pull/file?${qs({ host: src.host, repo: src.repo, sha: src.sha, path })}`,
    ).then((r) => r.text),
  commitPull: (id: string, hash: string, subject: string) =>
    call<CommitPull | null>(`${repo(id)}/commit-pull?${qs({ hash, subject })}`),
  branchPull: (id: string, branch: string) =>
    call<BranchPull | null>(`${repo(id)}/branch-pull?branch=${encodeURIComponent(branch)}`),
  tree: (id: string) => call<{ files: string[]; cut: boolean }>(`${repo(id)}/tree`),
  grep: (id: string, o: { q: string; caseSensitive: boolean; word: boolean; regex: boolean; path: string }) =>
    call<{ hits: GrepHit[]; cut: boolean }>(
      `${repo(id)}/grep?${qs({ q: o.q, case: o.caseSensitive ? '1' : '', word: o.word ? '1' : '', regex: o.regex ? '1' : '', path: o.path })}`,
    ),
  blame: (id: string, path: string, rev = '') => call<BlameLine[]>(`${repo(id)}/blame?${qs({ path, rev })}`),
  branches: (id: string) => call<Branch[]>(`${repo(id)}/branches`),
  switchBranch: (id: string, name: string, remote: boolean) =>
    call<RepoSummary>(`${repo(id)}/switch`, { body: { name, remote } }),
  deleteBranch: (id: string, name: string, force: boolean) =>
    call<RepoSummary>(`${repo(id)}/delete-branch`, { body: { name, force } }),
  deleteMerged: (id: string) =>
    call<{ deleted: string[]; summary: RepoSummary }>(`${repo(id)}/delete-merged`, { body: {} }),
  pullDefaults: (id: string) => call<PullDefaults>(`${repo(id)}/pull-defaults`),
  createPull: (id: string, p: { title: string; body: string; base: string; draft: boolean }) =>
    call<{ url: string; number: number; jira?: string }>(`${repo(id)}/create-pull`, { body: p }),
  history: (id: string, path: string) => call<Commit[]>(`${repo(id)}/history?${qs({ path })}`),
  open: (id: string, path: string, line: number, editor: EditorId) =>
    call<{ ok: true }>(`${repo(id)}/open`, { body: { path, line, editor } }),

  pulls: (refresh = false) => call<PullLists>(`/api/pulls${refresh ? '?refresh' : ''}`),
  pull: (p: PullKey) =>
    call<PullDetail>(`/api/pull?host=${encodeURIComponent(p.host)}&repo=${encodeURIComponent(p.repo)}&n=${p.number}`),
  pullViewed: (p: PullKey, path: string, key: string, value: boolean) =>
    call<{ ok: true }>('/api/pull/reviewed', { body: { ...pk(p), path, key, value } }),
  checkout: (p: PullKey) => call<{ repoId: string }>('/api/pull/checkout', { body: pk(p) }),
  pullTestFolder: (p: PullKey) => call<{ path: string; note: string }>('/api/pull/test-folder', { body: pk(p) }),
  editPull: (
    p: PullKey,
    o: { addReviewers?: string[]; removeReviewers?: string[]; addLabels?: string[]; removeLabels?: string[] },
  ) => call<{ ok: true }>('/api/pull/edit', { body: { ...pk(p), ...o } }),
  repoLabels: (p: PullKey) => call<Label[]>(`/api/pull/labels?${pq(p)}`),
  pullCommits: (p: PullKey) => call<PullCommit[]>(`/api/pull/commits?${pq(p)}`),
  pullCommitFiles: (p: PullKey, sha: string) => call<FileChange[]>(`/api/pull/commit-files?${pq(p)}&${qs({ sha })}`),
  pullCompare: (p: PullKey, base: string, head: string) =>
    call<FileChange[]>(`/api/pull/compare?${pq(p)}&${qs({ base, head })}`),
  reply: (p: PullKey, commentId: number, body: string) =>
    call<{ ok: true }>('/api/pull/reply', { body: { ...pk(p), commentId, body } }),
  resolveThread: (p: PullKey, threadId: string, resolved: boolean) =>
    call<{ ok: true }>('/api/pull/resolve', { body: { ...pk(p), threadId, resolved } }),
  checkLog: (p: PullKey, job: number) =>
    call<{ log: string }>(`/api/pull/log?${qs({ host: p.host, repo: p.repo, n: String(p.number), job: String(job) })}`),
  merge: (p: PullKey, method: 'merge' | 'squash' | 'rebase', deleteBranch: boolean) =>
    call<{ ok: true; jira?: string }>('/api/pull/merge', { body: { ...pk(p), method, deleteBranch } }),
  submitReview: (p: PullKey, draft: ReviewDraft) =>
    call<{ ok: true }>('/api/pull/review', { body: { ...pk(p), ...draft } }),
}

export type PullKey = Pick<PullRequest, 'host' | 'repo' | 'number'>
const pk = (p: PullKey) => ({ host: p.host, repo: p.repo, n: p.number })
const pq = (p: PullKey) => qs({ host: p.host, repo: p.repo, n: String(p.number) })
