import type {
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
} from '../../shared/types.ts'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function call<T>(path: string, init?: { body: unknown }): Promise<T> {
  const res = await fetch(path, {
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

export interface ReleaseInfo {
  current: string
  latest: string | null
  updateAvailable: boolean
  canUpdate: boolean
}

export const api = {
  release: (check = false) => call<ReleaseInfo>(`/api/version${check ? '?check' : ''}`),
  update: () => call<{ version: string }>('/api/update', { body: {} }),
  repos: () => call<RepoSummary[]>('/api/repos'),
  config: () => call<{ roots: string[] }>('/api/config'),
  addRoot: (path: string) =>
    call<{ roots: string[]; added: string; found: number }>('/api/config/roots', { body: { path } }),
  pickFolder: () => call<{ path: string | null }>('/api/folders/pick', { body: {} }),
  folders: () => call<{ path: string; repos: number }[]>('/api/folders'),
  folderSuggestions: () => call<{ path: string; repos: number }[]>('/api/folders/suggestions'),
  removeRoot: (path: string) => call<{ roots: string[] }>('/api/config/roots', { body: { path, remove: true } }),
  search: (q: string) => call<CommitHit[]>(`/api/search?q=${encodeURIComponent(q)}`),
  changes: (id: string) => call<FileChange[]>(`${repo(id)}/changes`),
  commits: (id: string, q = '') => call<Commit[]>(`${repo(id)}/commits?q=${encodeURIComponent(q)}`),
  commit: (id: string, hash: string) => call<CommitDetail>(`${repo(id)}/commits/${hash}`),
  sync: (id: string, op: SyncOp) => call<RepoSummary>(`${repo(id)}/sync`, { body: { op } }),
  branch: (id: string, name: string, hash: string) => call<RepoSummary>(`${repo(id)}/branch`, { body: { name, hash } }),
  reviewed: (id: string, path: string, key: string, value: boolean) =>
    call<{ ok: true }>(`${repo(id)}/reviewed`, { body: { path, key, value } }),
  commitFiles: (id: string, message: string, paths: string[], push: boolean) =>
    call<{ hash: string; summary: RepoSummary }>(`${repo(id)}/commit`, { body: { message, paths, push } }),
  discard: (id: string, path: string) => call<RepoSummary>(`${repo(id)}/discard`, { body: { path } }),
  compare: (id: string, from: string, to: string) =>
    call<FileChange[]>(`${repo(id)}/compare?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  stashes: (id: string) => call<Stash[]>(`${repo(id)}/stashes`),
  stashDiff: (id: string, index: number) => call<FileChange[]>(`${repo(id)}/stashes/${index}`),
  stash: (id: string, index: number, action: 'apply' | 'pop' | 'drop') =>
    call<RepoSummary>(`${repo(id)}/stash`, { body: { index, action } }),
  worktrees: (id: string) => call<Worktree[]>(`${repo(id)}/worktrees`),

  pulls: (refresh = false) => call<PullLists>(`/api/pulls${refresh ? '?refresh' : ''}`),
  pull: (p: PullKey) =>
    call<PullDetail>(`/api/pull?host=${encodeURIComponent(p.host)}&repo=${encodeURIComponent(p.repo)}&n=${p.number}`),
  pullViewed: (p: PullKey, path: string, key: string, value: boolean) =>
    call<{ ok: true }>('/api/pull/reviewed', { body: { ...pk(p), path, key, value } }),
  checkout: (p: PullKey) => call<{ repoId: string }>('/api/pull/checkout', { body: pk(p) }),
  submitReview: (p: PullKey, draft: ReviewDraft) =>
    call<{ ok: true }>('/api/pull/review', { body: { ...pk(p), ...draft } }),
}

export type PullKey = Pick<PullRequest, 'host' | 'repo' | 'number'>
const pk = (p: PullKey) => ({ host: p.host, repo: p.repo, n: p.number })
