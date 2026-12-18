import { describe, expect, it } from 'vitest'

import type { RepoSummary } from '../../../../../../shared/types/index.ts'
import { DAY, stale } from './utils'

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
