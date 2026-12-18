// App state: the repo list, what is running, toasts. Detail views load their own data
// and reload whenever `version` changes (after any action, and when the window regains focus).
import { onNotify } from './lib/notify'
import { notifyPulls, notifyRepos, seenRepo } from './lib/desktopNotify'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PullLists, RepoSummary, SyncOp } from '../shared/types.ts'
import { ApiError, api } from './lib/api'

/** A message in the corner. Messages of one tone that come together share one toast. */
export interface Toast {
  id: number
  tone: 'ok' | 'error'
  /** One line each, oldest first. */
  items: string[]
  /** When it last grew: its time on screen starts again then. */
  at: number
}

/** A message that comes this soon after the last one of its tone joins its toast. */
const JOIN_MS = 2500
/** At most this many toasts at once; the oldest goes first. */
const MAX_TOASTS = 3

const VERB: Record<SyncOp, string> = { fetch: 'Fetched', pull: 'Pulled', push: 'Pushed' }
const POLL_MS = 60_000

// The last answers, kept in this browser: the page shows them at once, then the fresh ones.
const CACHE = 'git-desk:cache:'
function cached<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE + key) ?? 'null') as T | null
  } catch {
    return null
  }
}
function keep(key: string, value: unknown) {
  try {
    localStorage.setItem(CACHE + key, JSON.stringify(value))
  } catch {
    /* full: the cache is only a head start */
  }
}

export interface Desk {
  repos: RepoSummary[] | null
  /** The repositories shown are the last session's, until the first fresh answer. */
  stale: boolean
  roots: string[]
  locked: boolean
  busy: Record<string, SyncOp | undefined>
  toasts: Toast[]
  version: number
  bump: () => void
  sync: (id: string, op: SyncOp) => Promise<void>
  syncAll: (op: SyncOp) => Promise<void>
  createBranch: (id: string, name: string, hash: string) => Promise<boolean>
  /** Runs a history change (cherry-pick, revert, rebase, stash); conflicts send you to Changes. */
  rewrite: (
    id: string,
    run: () => Promise<RepoSummary | { conflicts: boolean; summary: RepoSummary }>,
    done: string,
  ) => Promise<boolean>
  addRoot: (path: string) => Promise<void>
  removeRoot: (path: string) => Promise<void>
  toast: (text: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
  /** Pull requests that involve you (null until loaded); pullsError when gh is missing or fails. */
  pulls: PullLists | null
  pullsError: string | null
  loadPulls: (refresh?: boolean) => Promise<void>
}

export function useDesk(): Desk {
  const [repos, setRepos] = useState<RepoSummary[] | null>(() => cached('repos'))
  const [stale, setStale] = useState(() => cached('repos') !== null)
  const [roots, setRoots] = useState<string[]>(() => cached('roots') ?? [])
  const [locked, setLocked] = useState(false)
  const [busy, setBusy] = useState<Record<string, SyncOp | undefined>>({})
  const [toasts, setToasts] = useState<Toast[]>([])
  const [version, setVersion] = useState(0)
  const nextToast = useRef(1)
  const [pulls, setPulls] = useState<PullLists | null>(() => cached('pulls'))
  const [pullsError, setPullsError] = useState<string | null>(null)

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const now = Date.now()
    setToasts((all) => {
      const i = all.findLastIndex((x) => x.tone === tone && now - x.at < JOIN_MS)
      if (i >= 0) {
        const t = all[i]
        const items = t.items.includes(text) ? t.items : [...t.items, text]
        return all.map((x, k) => (k === i ? { ...t, items, at: now } : x))
      }
      return [...all, { id: nextToast.current++, tone, items: [text], at: now }].slice(-MAX_TOASTS)
    })
  }, [])
  const dismissToast = useCallback((id: number) => setToasts((all) => all.filter((x) => x.id !== id)), [])
  useEffect(() => onNotify(toast), [toast])

  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) setLocked(true)
      else toast(e instanceof Error ? e.message : String(e), 'error')
    },
    [toast],
  )

  const load = useCallback(async () => {
    try {
      const [list, config] = await Promise.all([api.repos(), api.config()])
      setRepos(list)
      setStale(false)
      keep('repos', list)
      keep('roots', config.roots)
      notifyRepos(list, toast)
      setRoots(config.roots)
      setLocked(false)
    } catch (e) {
      fail(e)
    }
  }, [fail, toast])

  const loadPulls = useCallback(
    async (refresh = false) => {
      try {
        const lists = await api.pulls(refresh)
        setPulls(lists)
        keep('pulls', lists)
        notifyPulls(lists, toast)
        setPullsError(null)
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 401)) setPullsError(e instanceof Error ? e.message : String(e))
      }
    },
    [toast],
  )

  const bump = useCallback(() => {
    setVersion((v) => v + 1)
    void load()
  }, [load])

  useEffect(() => {
    void load()
    void loadPulls()
    const timer = setInterval(() => {
      void load()
      void loadPulls()
    }, POLL_MS)
    const onFocus = () => {
      bump()
      void loadPulls()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [load, bump, loadPulls])

  const put = (summary: RepoSummary) => (
    seenRepo(summary),
    setRepos((all) => all?.map((r) => (r.id === summary.id ? summary : r)) ?? all)
  )

  const sync = useCallback(
    async (id: string, op: SyncOp) => {
      setBusy((b) => ({ ...b, [id]: op }))
      try {
        const summary = await api.sync(id, op)
        put(summary)
        toast(`${VERB[op]} ${summary.name}`)
        setVersion((v) => v + 1)
      } catch (e) {
        fail(e)
      } finally {
        setBusy((b) => ({ ...b, [id]: undefined }))
      }
    },
    [toast, fail],
  )

  const syncAll = useCallback(
    async (op: SyncOp) => {
      const list = repos ?? []
      setBusy(Object.fromEntries(list.map((r) => [r.id, op])))
      const failed: string[] = []
      // A few at a time: enough to be quick, not so many that the remote rate-limits.
      const queue = [...list]
      const worker = async () => {
        for (let r = queue.shift(); r; r = queue.shift()) {
          const repo = r
          try {
            put(await api.sync(repo.id, op))
          } catch (e) {
            failed.push(`${repo.name}: ${e instanceof Error ? e.message : String(e)}`)
          } finally {
            setBusy((b) => ({ ...b, [repo.id]: undefined }))
          }
        }
      }
      await Promise.all(Array.from({ length: 4 }, worker))
      if (failed.length) failed.forEach((f) => toast(f, 'error'))
      else toast(`${VERB[op]} all ${list.length} repositories`)
      setVersion((v) => v + 1)
    },
    [repos, toast],
  )

  const createBranch = useCallback(
    async (id: string, name: string, hash: string) => {
      try {
        put(await api.branch(id, name, hash))
        toast(`Switched to new branch ${name} at ${hash.slice(0, 7)}`)
        setVersion((v) => v + 1)
        return true
      } catch (e) {
        fail(e)
        return false
      }
    },
    [toast, fail],
  )

  const rewrite = useCallback(
    async (
      id: string,
      run: () => Promise<RepoSummary | { conflicts: boolean; summary: RepoSummary }>,
      done: string,
    ) => {
      try {
        const r = await run()
        const summary = 'summary' in r ? r.summary : r
        put(summary)
        setVersion((v) => v + 1)
        if ('conflicts' in r && r.conflicts) {
          toast('Stopped on conflicts: resolve them in Changes', 'error')
          location.hash = `#/repo/${id}?tab=changes`
        } else toast(done)
        return true
      } catch (e) {
        fail(e)
        return false
      }
    },
    [toast, fail],
  )

  const addRoot = useCallback(
    async (path: string) => {
      try {
        const res = await api.addRoot(path)
        setRoots(res.roots)
        const where = res.added.replace(/^\/(Users|home)\/[^/]+/, '~')
        if (res.found) toast(`Found ${res.found} ${res.found === 1 ? 'repository' : 'repositories'} in ${where}`)
        else toast(`No repositories in ${where} (looked two levels deep)`, 'error')
        await load()
      } catch (e) {
        fail(e)
      }
    },
    [load, fail, toast],
  )

  const removeRoot = useCallback(
    async (path: string) => {
      try {
        await api.removeRoot(path)
        await load()
      } catch (e) {
        fail(e)
      }
    },
    [load, fail],
  )

  return {
    repos,
    stale,
    roots,
    locked,
    busy,
    toasts,
    dismissToast,
    version,
    bump,
    sync,
    syncAll,
    createBranch,
    rewrite,
    addRoot,
    removeRoot,
    toast,
    pulls,
    pullsError,
    loadPulls,
  }
}
