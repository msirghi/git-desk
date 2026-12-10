// PROTOTYPE — in-memory stand-in for git. Every action fakes a short delay.
import { useCallback, useRef, useState } from 'react'
import { INITIAL_REPOS, type Commit, type Repo, type SyncOp } from './data'

export interface Toast {
  id: number
  text: string
}

export interface CommitHit {
  repo: Repo
  commit: Commit
}

export interface GitStore {
  repos: Repo[]
  toasts: Toast[]
  sync: (repoId: string, op: SyncOp) => void
  syncAll: (op: SyncOp) => void
  createBranch: (repoId: string, name: string, hash: string) => void
  toggleReviewed: (repoId: string, path: string) => void
  findCommits: (query: string, repoId?: string) => CommitHit[]
}

const DELAY: Record<SyncOp, number> = { fetch: 700, pull: 1100, push: 900 }
const VERB: Record<SyncOp, string> = { fetch: 'Fetched', pull: 'Pulled', push: 'Pushed' }

export function useGitStore(): GitStore {
  const [repos, setRepos] = useState<Repo[]>(INITIAL_REPOS)
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextToast = useRef(1)

  const toast = useCallback((text: string) => {
    const id = nextToast.current++
    setToasts((t) => [...t, { id, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800)
  }, [])

  const update = useCallback((id: string, change: (r: Repo) => Repo) => {
    setRepos((all) => all.map((r) => (r.id === id ? change(r) : r)))
  }, [])

  const sync = useCallback(
    (repoId: string, op: SyncOp) => {
      update(repoId, (r) => ({ ...r, busy: op }))
      setTimeout(() => {
        let name = repoId
        update(repoId, (r) => {
          name = r.name
          const done = { ...r, busy: null, lastFetched: 'just now' }
          if (op === 'pull') return { ...done, behind: 0 }
          if (op === 'push') return { ...done, ahead: 0 }
          return done
        })
        toast(`${VERB[op]} ${name}`)
      }, DELAY[op])
    },
    [toast, update],
  )

  const syncAll = useCallback(
    (op: SyncOp) => {
      setRepos((all) => all.map((r) => ({ ...r, busy: op })))
      setTimeout(() => {
        setRepos((all) =>
          all.map((r) => ({
            ...r,
            busy: null,
            lastFetched: 'just now',
            behind: op === 'pull' ? 0 : r.behind,
            ahead: op === 'push' ? 0 : r.ahead,
          })),
        )
        toast(`${VERB[op]} all ${INITIAL_REPOS.length} repositories`)
      }, DELAY[op] + 600)
    },
    [toast],
  )

  const createBranch = useCallback(
    (repoId: string, name: string, hash: string) => {
      update(repoId, (r) => ({
        ...r,
        branch: name,
        ahead: 0,
        behind: 0,
        commits: r.commits.map((c) => ({
          ...c,
          refs:
            c.hash === hash
              ? ['HEAD', name, ...c.refs.filter((x) => x !== 'HEAD')]
              : c.refs.filter((x) => x !== 'HEAD'),
        })),
      }))
      toast(`Switched to new branch ${name} at ${hash.slice(0, 7)}`)
    },
    [toast, update],
  )

  const toggleReviewed = useCallback(
    (repoId: string, path: string) => {
      update(repoId, (r) => ({
        ...r,
        changes: r.changes.map((f) => (f.path === path ? { ...f, reviewed: !f.reviewed } : f)),
      }))
    },
    [update],
  )

  const findCommits = useCallback(
    (query: string, repoId?: string): CommitHit[] => {
      const q = query.trim().toLowerCase()
      if (!q) return []
      return repos
        .filter((r) => !repoId || r.id === repoId)
        .flatMap((repo) =>
          repo.commits
            .filter((c) => c.hash.startsWith(q) || c.message.toLowerCase().includes(q))
            .map((commit) => ({ repo, commit })),
        )
    },
    [repos],
  )

  return { repos, toasts, sync, syncAll, createBranch, toggleReviewed, findCommits }
}
