import { afterEach, describe, expect, it } from 'vitest'

import type { RepoSummary } from '../../../../../../shared/types.ts'
import { DAY, readList, stale } from './utils'

const repo = (changedSince?: string) => ({ changedSince }) as RepoSummary

describe('stale', () => {
  const now = Date.parse('2026-12-18T12:00:00Z')
  it('is true for changes older than a day', () => {
    expect(stale(repo(new Date(now - DAY - 1).toISOString()), now)).toBe(true)
  })
  it('is false for recent changes, or none', () => {
    expect(stale(repo(new Date(now - DAY + 60_000).toISOString()), now)).toBe(false)
    expect(stale(repo(), now)).toBe(false)
  })
})

describe('readList', () => {
  afterEach(() => localStorage.clear())
  it('reads the strings back', () => {
    localStorage.setItem('k', JSON.stringify(['a', 'b']))
    expect(readList('k')).toEqual(['a', 'b'])
  })
  it('drops what is not a string, and reads broken JSON as empty', () => {
    localStorage.setItem('k', JSON.stringify(['a', 1, null]))
    expect(readList('k')).toEqual(['a'])
    localStorage.setItem('k', '{oops')
    expect(readList('k')).toEqual([])
    expect(readList('missing')).toEqual([])
  })
})
