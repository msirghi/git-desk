// App state: the repo list, what is running, toasts. Detail views load their own data
// and reload whenever `version` changes (after any action, and when the window regains focus).
import { onNotify } from './lib/notify'
import { notifyPulls, notifyRepos, seenRepo } from './lib/desktopNotify'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PullLists, RepoSummary, SyncOp } from '../shared/types.ts'
import { ApiError, api } from './lib/api'
import { readStored, writeStored } from './lib/storage'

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
const cached = <T>(key: string): T | null => readStored<T | null>(CACHE + key, null)
// when the browser is full, writeStored says so; the cache is only a head start
const keep = (key: string, value: unknown) => writeStored(CACHE + key, value)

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
  repoVersion: (repoId: string) => number
  bumpRepo: (repoId: string) => void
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
  const [allRepoVersion, setAllRepoVersion] = useState(0)
  const [repoVersions, setRepoVersions] = useState<Record<string, number>>({})
  const reposRef = useRef(repos)
  const loadSequence = useRef(0)
  const pullSequence = useRef(0)
  const summarySequence = useRef(new Map<string, object>())
  useEffect(() => {
    reposRef.current = repos
  }, [repos])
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
    const sequence = ++loadSequence.current
    try {
      const [list, config] = await Promise.all([api.repos(), api.config()])
      if (sequence !== loadSequence.current) return
      summarySequence.current.clear()
      setRepos(list)
      setStale(false)
      keep('repos', list)
      keep('roots', config.roots)
      notifyRepos(list, toast)
      setRoots(config.roots)
      setLocked(false)
    } catch (e) {
      if (sequence === loadSequence.current) fail(e)
    }
  }, [fail, toast])

  const loadPulls = useCallback(
    async (refresh = false) => {
      const sequence = ++pullSequence.current
      try {
        const lists = await api.pulls(refresh)
        if (sequence !== pullSequence.current) return
        setPulls(lists)
        keep('pulls', lists)
        notifyPulls(lists, toast)
        setPullsError(null)
      } catch (e) {
        if (sequence === pullSequence.current && !(e instanceof ApiError && e.status === 401))
          setPullsError(e instanceof Error ? e.message : String(e))
      }
    },
    [toast],
  )

  const bump = useCallback(() => {
    setVersion((v) => v + 1)
    setAllRepoVersion((v) => v + 1)
    void load()
  }, [load])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- load sets state only once its request answers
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

  const family = useCallback((id: string) => {
    const list = reposRef.current ?? []
    const root = list.find((r) => r.id === id)?.worktreeOf ?? id
    return [...new Set([id, ...list.filter((r) => r.id === root || r.worktreeOf === root).map((r) => r.id)])]
  }, [])

  const invalidateRepo = useCallback(
    (id: string) => {
      const ids = family(id)
      setRepoVersions((previous) => {
        const next = { ...previous }
        for (const id of ids) next[id] = (next[id] ?? 0) + 1
        return next
      })
      setVersion((v) => v + 1)
    },
    [family],
  )

  const put = useCallback((summary: RepoSummary) => {
    // An in-flight list must not overwrite an answer from a later mutation.
    loadSequence.current++
    summarySequence.current.delete(summary.id)
    seenRepo(summary)
    setRepos((all) => all?.map((r) => (r.id === summary.id ? summary : r)) ?? all)
  }, [])

  const bumpRepo = useCallback(
    (id: string) => {
      invalidateRepo(id)
      loadSequence.current++
      for (const member of family(id)) {
        const key = {}
        summarySequence.current.set(member, key)
        void api.repoSummary(member).then(
          (summary) => {
            if (summarySequence.current.get(member) === key) put(summary)
          },
          (e: unknown) => {
            if (summarySequence.current.get(member) === key) {
              summarySequence.current.delete(member)
              fail(e)
            }
          },
        )
      }
    },
    [family, fail, invalidateRepo, put],
  )

  const sync = useCallback(
    async (id: string, op: SyncOp) => {
      setBusy((b) => ({ ...b, [id]: op }))
      try {
        const summary = await api.sync(id, op)
        put(summary)
        toast(`${VERB[op]} ${summary.name}`)
        invalidateRepo(id)
      } catch (e) {
        fail(e)
      } finally {
        setBusy((b) => ({ ...b, [id]: undefined }))
      }
    },
    [toast, fail, put, invalidateRepo],
  )

  const syncAll = useCallback(
    async (op: SyncOp) => {
      const list = repos ?? []
      setBusy(Object.fromEntries(list.map((r) => [r.id, op])))
      const failed: string[] = []
      // A few at a time: enough to be quick, not so many that the remote rate-limits.
      const groups = new Map<string, RepoSummary[]>()
      for (const repo of list) {
        const key = repo.worktreeOf ?? repo.id
        const group = groups.get(key)
        if (group) group.push(repo)
        else groups.set(key, [repo])
      }
      const queue = [...groups.values()]
      const worker = async () => {
        for (let group = queue.shift(); group; group = queue.shift()) {
          for (const repo of group) {
            try {
              put(await api.sync(repo.id, op))
            } catch (e) {
              failed.push(`${repo.name}: ${e instanceof Error ? e.message : String(e)}`)
            } finally {
              setBusy((b) => ({ ...b, [repo.id]: undefined }))
            }
          }
        }
      }
      await Promise.all(Array.from({ length: 4 }, worker))
      if (failed.length) failed.forEach((f) => toast(f, 'error'))
      else toast(`${VERB[op]} all ${list.length} repositories`)
      setVersion((v) => v + 1)
      setAllRepoVersion((v) => v + 1)
    },
    [repos, toast, put],
  )

  const createBranch = useCallback(
    async (id: string, name: string, hash: string) => {
      try {
        put(await api.branch(id, name, hash))
        toast(`Switched to new branch ${name} at ${hash.slice(0, 7)}`)
        invalidateRepo(id)
        return true
      } catch (e) {
        fail(e)
        return false
      }
    },
    [toast, fail, invalidateRepo, put],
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
        invalidateRepo(id)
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
    [toast, fail, invalidateRepo, put],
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
    repoVersion: (id) => allRepoVersion + (repoVersions[id] ?? 0),
    bumpRepo,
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
