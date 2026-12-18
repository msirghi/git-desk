// Live changes: one file watcher per repository that a page is looking at, shared by
// every page open on it. A burst of writes (an agent saving files) becomes one event.
import { watch, type FSWatcher } from 'node:fs'
import type { RepoRef } from '../git/index.ts'

type Listener = () => void
const watchers = new Map<string, { watcher: FSWatcher; listeners: Set<Listener>; timer?: NodeJS.Timeout }>()

/** Paths whose changes don't change what the review shows. */
function ignored(file: string): boolean {
  const p = file.replace(/\\/g, '/')
  if (p.startsWith('.git/')) return !(p === '.git/index' || p === '.git/HEAD' || p.startsWith('.git/refs/'))
  return /(^|\/)(node_modules|\.next|\.turbo|dist|build|coverage|\.cache)(\/|$)/.test(p) || p.endsWith('.lock')
}

export function subscribe(repo: RepoRef, fn: Listener): () => void {
  let entry = watchers.get(repo.id)
  if (!entry) {
    const listeners = new Set<Listener>()
    const watcher = watch(repo.path, { recursive: true }, (_event, file) => {
      if (file && ignored(String(file))) return
      const e = watchers.get(repo.id)
      if (!e) return
      clearTimeout(e.timer)
      e.timer = setTimeout(() => e.listeners.forEach((l) => l()), 400)
    })
    watcher.on('error', () => {})
    entry = { watcher, listeners }
    watchers.set(repo.id, entry)
  }
  entry.listeners.add(fn)
  return () => {
    const e = watchers.get(repo.id)
    if (!e) return
    e.listeners.delete(fn)
    if (!e.listeners.size) {
      clearTimeout(e.timer)
      e.watcher.close()
      watchers.delete(repo.id)
    }
  }
}
