// Jira on the page: the settings (loaded once), issue keys in branch names and titles, and
// a small cache of issues so a key anywhere can show its summary and status.
import { useEffect, useState, useSyncExternalStore } from 'react'
import type {
  JiraIssue,
  JiraIssueDetail,
  JiraLinks,
  JiraMoves,
  JiraSettings,
  JiraStarted,
  Todo,
} from '../../shared/types.ts'
import { ApiError } from './api'

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/jira/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'content-type': 'application/json', 'x-git-desk': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data: unknown = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`)
  return data as T
}

const q = (o: Record<string, string>) => new URLSearchParams(o).toString()

export const jiraApi = {
  settings: () => call<JiraSettings>('settings'),
  save: (o: {
    site?: string
    email?: string
    token?: string
    moves?: Partial<JiraMoves>
    branchFormat?: string
    commitKey?: boolean
    clear?: boolean
  }) => call<JiraSettings>('settings', o),
  test: () => call<{ name: string }>('test', {}),
  mine: (view: 'sprint' | 'open') => call<{ issues: JiraIssue[]; sprints: boolean }>(`mine?${q({ view })}`),
  issues: (keys: string[]) => call<JiraIssue[]>(`issues?${q({ keys: keys.join(',') })}`),
  issue: (key: string) => call<JiraIssueDetail>(`issue?${q({ key })}`),
  links: (keys: string[]) => call<Record<string, JiraLinks>>(`links?${q({ keys: keys.join(',') })}`),
  branchName: (key: string, summary: string) => call<{ branch: string }>(`branch-name?${q({ key, summary })}`),
  transition: (key: string, id: string) => call<JiraIssueDetail>('transition', { key, id }),
  start: (repoId: string, o: { key: string; base?: string; worktree: boolean; taskFile: boolean; branch?: string }) =>
    repoCall<JiraStarted>(repoId, 'jira-start', o),
  taskFile: (repoId: string, key: string) => repoCall<{ file: string }>(repoId, 'task-file', { key }),
  create: (o: { project: string; summary: string; description?: string; parent?: string; todoId?: string }) =>
    call<{ key: string; todo: Todo | null }>('create', o),
  comment: (key: string, text: string) => call<{ ok: true }>('comment', { key, text }),
  updateDraft: (key: string) => call<{ text: string }>(`update-draft?${q({ key })}`),
}

async function repoCall<T>(repoId: string, action: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/repos/${repoId}/${action}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-git-desk': '1' },
    body: JSON.stringify(body),
  })
  const data: unknown = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`)
  return data as T
}

// ---- settings, shared by every page ------------------------------------------------------

let settings: JiraSettings | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function reloadJira(next?: JiraSettings) {
  if (next) {
    settings = next
    emit()
    return
  }
  loading = jiraApi.settings().then(
    (s) => {
      settings = s
      emit()
    },
    () => {},
  )
}

function subscribe(l: () => void) {
  listeners.add(l)
  if (!settings && !loading) reloadJira()
  return () => listeners.delete(l)
}

export function useJiraSettings(): JiraSettings | null {
  return useSyncExternalStore(subscribe, () => settings)
}

export const jiraOn = (s: JiraSettings | null) => !!(s && s.site && s.email && s.hasToken)

/** The issue key in a branch name or title: PROJ-123, or proj-123 for a known project. */
export function keyIn(text: string | null | undefined, projects: string[]): string | null {
  if (!text) return null
  for (const m of text.matchAll(/(?<![A-Za-z0-9])([A-Za-z][A-Za-z0-9_]+)-(\d+)(?![A-Za-z0-9])/g)) {
    const project = m[1].toUpperCase()
    if (projects.length ? projects.includes(project) : m[1] === project) return `${project}-${m[2]}`
  }
  return null
}

/** The key of this text when Jira is connected. */
export function useIssueKey(text: string | null | undefined): string | null {
  const s = useJiraSettings()
  return jiraOn(s) ? keyIn(text, s!.projects) : null
}

// ---- issues by key, cached a couple of minutes ---------------------------------------------

const cache = new Map<string, { at: number; issue: JiraIssue | null }>()
const TTL = 120_000
let batch: Set<string> | null = null
const waiters = new Set<() => void>()

/** Issues seen so far (your tickets, chips): what search looks through. */
export function knownIssues(): JiraIssue[] {
  return [...cache.values()].map((c) => c.issue).filter((i): i is JiraIssue => !!i)
}

export function rememberIssues(list: JiraIssue[]) {
  const at = Date.now()
  for (const i of list) cache.set(i.key, { at, issue: i })
  waiters.forEach((w) => w())
}

function want(key: string) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return
  if (!batch) {
    batch = new Set()
    setTimeout(() => {
      const keys = [...batch!]
      batch = null
      jiraApi.issues(keys).then(
        (list) => {
          const at = Date.now()
          for (const k of keys) cache.set(k, { at, issue: list.find((i) => i.key === k) ?? null })
          waiters.forEach((w) => w())
        },
        () => {
          for (const k of keys) cache.set(k, { at: Date.now(), issue: null })
        },
      )
    }, 50)
  }
  batch.add(key)
}

/** The issue for a key (null while unknown, or when Jira doesn't know it). */
export function useIssue(key: string | null): JiraIssue | null {
  const [, bump] = useState(0)
  useEffect(() => {
    if (!key) return
    const w = () => bump((n) => n + 1)
    waiters.add(w)
    want(key)
    return () => {
      waiters.delete(w)
    }
  }, [key])
  return key ? (cache.get(key)?.issue ?? null) : null
}

// ---- the issue panel, opened from anywhere -------------------------------------------------

export const OPEN_ISSUE = 'git-desk:open-issue'
export function openIssue(key: string) {
  window.dispatchEvent(new CustomEvent(OPEN_ISSUE, { detail: key }))
}

/**
 * Issue keys a search box means: "PROJ-123", or just "123" (or "#123") for each project
 * you have issues in, the one you use most first.
 */
export function issueKeysFor(query: string, s: JiraSettings | null): string[] {
  if (!jiraOn(s)) return []
  const q = query.trim()
  const key = keyIn(q, s!.projects) ?? (/^[A-Za-z][A-Za-z0-9_]+-\d+$/.test(q) ? q.toUpperCase() : null)
  if (key) return [key]
  const n = /^#?(\d{1,7})$/.exec(q)?.[1]
  if (!n) return []
  const uses = new Map<string, number>()
  for (const i of knownIssues()) uses.set(i.key.split('-')[0], (uses.get(i.key.split('-')[0]) ?? 0) + 1)
  return s!.projects
    .toSorted((a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0) || a.localeCompare(b))
    .slice(0, 3)
    .map((p) => `${p}-${Number(n)}`)
}
