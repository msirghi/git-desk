import type { Dir } from '../PathBar'
import type { Mode, Open } from '../types'
import { asObject, readStored } from '../../../../../lib/storage'

export const stateKey = (id: string) => `git-desk:files:${id}`
export function loadState(id: string): { mode: Mode; open: Open | null; q: string } {
  // the file stays open; the finder, not the text search, is what you come back to
  const saved = readStored<{ open?: Open | null }>(stateKey(id), {}, { area: 'session', parse: asObject })
  return { mode: 'files', open: saved.open ?? null, q: '' }
}

export function buildTree(paths: string[]): Dir {
  const root: Dir = { name: '', path: '', dirs: [], files: [] }
  const index = new Map<string, Dir>([['', root]])
  for (const p of paths) {
    const parts = p.split('/')
    let node = root
    for (let i = 0; i < parts.length - 1; i++) {
      const path = parts.slice(0, i + 1).join('/')
      let next = index.get(path)
      if (!next) {
        next = { name: parts[i], path, dirs: [], files: [] }
        index.set(path, next)
        node.dirs.push(next)
      }
      node = next
    }
    node.files.push(p)
  }
  const sort = (d: Dir) => {
    d.dirs.sort((a, b) => a.name.localeCompare(b.name))
    d.dirs.forEach(sort)
  }
  sort(root)
  return root
}

export function withParents(s: Set<string>, path: string | null): Set<string> {
  if (!path) return s
  const next = new Set(s)
  const parts = path.split('/')
  for (let i = 1; i < parts.length; i++) next.add(parts.slice(0, i).join('/'))
  return next
}
