// The list of a repository's files (for the Files tab and ⌘P), kept for a little while so
// opening ⌘P again is instant, and a finder by name.
import { api } from './api'

const KEEP_MS = 30_000
const cache = new Map<string, { at: number; list: Promise<{ files: string[]; cut: boolean }> }>()

export function filesOf(repoId: string, fresh = false): Promise<{ files: string[]; cut: boolean }> {
  const hit = cache.get(repoId)
  if (hit && !fresh && Date.now() - hit.at < KEEP_MS) return hit.list
  const list = api.tree(repoId)
  cache.set(repoId, { at: Date.now(), list })
  list.catch(() => cache.delete(repoId))
  return list
}

/** Letters of the query in order, the closer together and nearer the file name the better. */
export function score(path: string, q: string): number {
  const p = path.toLowerCase()
  const name = p.slice(p.lastIndexOf('/') + 1)
  if (name.startsWith(q)) return 1000 - name.length
  if (name.includes(q)) return 800 - name.length
  if (p.includes(q)) return 600 - p.length / 10
  let gaps = 0
  let last = -1
  for (const c of q) {
    const at = p.indexOf(c, last + 1)
    if (at < 0) return -1
    if (last >= 0) gaps += at - last - 1
    last = at
  }
  return 300 - gaps - p.length / 20
}

/** The best matches for a query typed as you think of the name ("pullpg" → PullPage.tsx). */
export function findFiles(files: string[], query: string, limit = 200): string[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, '')
  if (!q) return []
  const out: { path: string; s: number }[] = []
  for (const p of files) {
    const s = score(p, q)
    if (s >= 0) out.push({ path: p, s })
  }
  return out
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.path)
}

/** Ask the Files tab to show a file; RepoPage switches to the tab. */
export const OPEN_FILE_EVENT = 'git-desk:open-file'
export function openFile(repoId: string, path: string, line?: number) {
  const key = `git-desk:files:${repoId}`
  let saved = {}
  try {
    saved = JSON.parse(sessionStorage.getItem(key) ?? '{}') as object
  } catch {
    /* start afresh */
  }
  sessionStorage.setItem(key, JSON.stringify({ ...saved, mode: 'files', open: { path, line } }))
  window.dispatchEvent(new CustomEvent(OPEN_FILE_EVENT, { detail: { repoId, path, line } }))
}
