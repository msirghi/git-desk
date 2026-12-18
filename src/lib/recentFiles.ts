// Files you worked with lately, in every repository: opened in the editor, picked in a
// review, found in the code search, read in the Markdown viewer. ⌘E lists them.
import { useSyncExternalStore } from 'react'
import { asList, readStored, writeStored } from './storage'

export interface RecentFile {
  repoId: string
  path: string
  line: number
  at: string
}

const STORE = 'git-desk:recent-files'
const MAX = 40
const listeners = new Set<() => void>()

let files = readStored<RecentFile[]>(STORE, [], {
  parse: (v) => asList<RecentFile>(v)?.filter((f) => typeof f?.path === 'string'),
})

export function recordFile(repoId: string, path: string, line = 1) {
  files = [
    { repoId, path, line, at: new Date().toISOString() },
    ...files.filter((f) => !(f.repoId === repoId && f.path === path)),
  ].slice(0, MAX)
  writeStored(STORE, files)
  for (const l of listeners) l()
}

export function useRecentFiles(): RecentFile[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => files,
  )
}
