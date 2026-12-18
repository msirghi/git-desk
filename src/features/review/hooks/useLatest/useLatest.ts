// Watching an agent work: the files it touched last come first, each with how long ago,
// the ones edited in the last few seconds stand out, and Follow keeps the newest in view.
import { useEffect, useRef, useState } from 'react'
import type { FileChange } from '../../../../../shared/types/index.ts'
import { fileId } from '../useReviewNav'
import { asBool, readStored, writeStored } from '../../../../lib/storage'

const LATEST_KEY = 'git-desk:latest'
const FOLLOW_KEY = 'git-desk:follow'
/** "Just changed": highlighted this long. */
export const FRESH_MS = 15_000

const saved = (k: string) => readStored(k, false, { parse: asBool })
const save = (k: string, v: boolean) => writeStored(k, v)

export function useLatest(files: FileChange[], enabled: boolean, openFile: (path: string) => void) {
  const [latest, setLatestState] = useState(() => enabled && saved(LATEST_KEY))
  const [follow, setFollowState] = useState(() => enabled && saved(FOLLOW_KEY))
  const [now, setNow] = useState(() => Date.now())
  const open = useRef(openFile)
  useEffect(() => {
    open.current = openFile
  })

  // When every file changed, worked out again when a new list of files arrives (React's
  // "adjust state when a prop changes"): the time on disk, or for a deleted file the
  // newest time in the list (it was deleted in the same burst of edits).
  const [times, setTimes] = useState<Times>({ files: null, seen: new Map(), at: {}, newest: null })
  if (enabled && times.files !== files) setTimes(nextTimes(times, files))
  const at = times.at

  // Follow: open the file that just changed and bring it into view.
  const newest = times.newest
  useEffect(() => {
    const path = newest?.path
    if (!path || !follow) return
    open.current(path)
    setTimeout(() => document.getElementById(fileId(path))?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0)
  }, [newest, follow])

  // "12 s ago" keeps counting
  useEffect(() => {
    if (!enabled || !latest) return
    const id = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(id)
  }, [enabled, latest])

  return {
    enabled,
    latest: enabled && latest,
    follow: enabled && follow,
    setLatest: (v: boolean) => {
      setLatestState(v)
      save(LATEST_KEY, v)
      if (!v && follow) {
        setFollowState(false)
        save(FOLLOW_KEY, false)
      }
    },
    setFollow: (v: boolean) => {
      setFollowState(v)
      save(FOLLOW_KEY, v)
      if (v && !latest) {
        setLatestState(true)
        save(LATEST_KEY, true)
      }
    },
    /** Newest first. */
    order: (list: FileChange[]) => list.toSorted((a, b) => (at[b.path] ?? 0) - (at[a.path] ?? 0)),
    at: (path: string) => at[path] || null,
    fresh: (path: string) => !!at[path] && Math.max(now, ...Object.values(at)) - at[path] < FRESH_MS,
    now: Math.max(now, ...Object.values(at)),
  }
}

export function sinceText(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 10) return 'just now'
  if (s < 60) return `${s} s ago`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return `${Math.round(h / 24)} d ago`
}

interface Times {
  files: FileChange[] | null
  seen: Map<string, { key: string; at: number }>
  at: Record<string, number>
  /** The file that changed last in this update (an object, so each update is a new value). */
  newest: { path: string } | null
}

function nextTimes(prev: Times, files: FileChange[]): Times {
  const first = prev.files === null
  const disk = (f: FileChange) => (f.modifiedAt ? Date.parse(f.modifiedAt) : NaN)
  const latestDisk = Math.max(0, ...files.map(disk).filter((n) => !Number.isNaN(n)))
  const seen = new Map<string, { key: string; at: number }>()
  let newest: { path: string; at: number } | null = null
  for (const f of files) {
    const before = prev.seen.get(f.path)
    const changed = !before || before.key !== f.key
    const d = disk(f)
    const when = !changed ? before.at : !Number.isNaN(d) ? d : first ? 0 : latestDisk
    seen.set(f.path, { key: f.key, at: when })
    if (changed && !first && (!newest || when >= newest.at)) newest = { path: f.path, at: when }
  }
  return {
    files,
    seen,
    at: Object.fromEntries([...seen].map(([p, v]) => [p, v.at])),
    newest: newest ? { path: newest.path } : null,
  }
}
