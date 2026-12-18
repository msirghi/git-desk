import { afterEach, describe, expect, it } from 'vitest'

import { clearStoredCache } from '../../../../../lib/storage'
import { buildTree, loadState, stateKey, withParents } from './utils'

describe('buildTree', () => {
  it('nests files under their folders, folders sorted by name', () => {
    const root = buildTree(['src/b/x.ts', 'README.md', 'src/a.ts', 'docs/z.md'])
    expect(root.files).toEqual(['README.md'])
    expect(root.dirs.map((d) => d.path)).toEqual(['docs', 'src'])
    const src = root.dirs[1]
    expect(src.files).toEqual(['src/a.ts'])
    expect(src.dirs.map((d) => [d.name, d.path, d.files])).toEqual([['b', 'src/b', ['src/b/x.ts']]])
  })

  it('is an empty root for no files', () => {
    expect(buildTree([])).toEqual({ name: '', path: '', dirs: [], files: [] })
  })
})

describe('withParents', () => {
  it('opens every folder above the path', () => {
    expect([...withParents(new Set(['x']), 'a/b/c.ts')]).toEqual(['x', 'a', 'a/b'])
  })
  it('leaves the set as it is with no path', () => {
    const s = new Set(['x'])
    expect(withParents(s, null)).toBe(s)
  })
})

describe('loadState', () => {
  afterEach(() => {
    sessionStorage.clear()
    clearStoredCache()
  })
  it('keeps the open file, and always comes back to the finder', () => {
    sessionStorage.setItem(stateKey('r1'), JSON.stringify({ mode: 'search', open: { path: 'a.ts', line: 3 } }))
    expect(loadState('r1')).toEqual({ mode: 'files', open: { path: 'a.ts', line: 3 }, q: '' })
  })
  it('starts empty when nothing or something broken is saved', () => {
    expect(loadState('none')).toEqual({ mode: 'files', open: null, q: '' })
    sessionStorage.setItem(stateKey('r2'), '{broken')
    expect(loadState('r2')).toEqual({ mode: 'files', open: null, q: '' })
  })
})
