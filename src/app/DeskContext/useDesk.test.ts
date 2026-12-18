import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { RepoSummary } from '../../../shared/types/index.ts'
import { api } from '../../lib/api'
import { useDesk } from './useDesk'

const repo = (id: string, worktreeOf?: string): RepoSummary => ({
  id,
  worktreeOf,
  name: id,
  path: `/tmp/${id}`,
  branch: 'main',
  detached: false,
  base: 'main',
  upstream: null,
  ahead: 0,
  behind: 0,
  changed: 0,
  toReview: 0,
  lastFetched: null,
  added: 0,
  removed: 0,
  remote: null,
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

it('refreshes only the selected repository family and never replaces it with an older list', async () => {
  const main = repo('main'),
    linked = repo('linked', 'main'),
    other = repo('other')
  const all = [main, linked, other]
  const list = vi.spyOn(api, 'repos').mockResolvedValue(all)
  vi.spyOn(api, 'config').mockResolvedValue({ roots: ['/tmp'], fetchEvery: 0, snapshotEvery: 0 })
  vi.spyOn(api, 'pulls').mockResolvedValue({
    login: 'test',
    reviewRequested: [],
    reviewed: [],
    mine: [],
    fetchedAt: '',
  })
  const summary = vi.spyOn(api, 'repoSummary').mockImplementation(async (id) => ({
    ...all.find((r) => r.id === id)!,
    changed: 1,
  }))
  const { result } = renderHook(useDesk)
  await waitFor(() => expect(result.current.repos).toEqual(all))

  let resolveOld!: (repos: RepoSummary[]) => void
  list.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveOld = resolve
      }),
  )
  act(() => result.current.bump())
  const otherVersion = result.current.repoVersion('other')
  const mainVersion = result.current.repoVersion('main')
  act(() => result.current.bumpRepo('linked'))
  await waitFor(() => expect(result.current.repos?.find((r) => r.id === 'main')?.changed).toBe(1))
  expect(summary.mock.calls.flat().sort()).toEqual(['linked', 'main'])
  expect(result.current.repoVersion('main')).toBe(mainVersion + 1)
  expect(result.current.repoVersion('other')).toBe(otherVersion)
  await act(async () => resolveOld(all))
  expect(result.current.repos?.find((r) => r.id === 'main')?.changed).toBe(1)
  expect(result.current.repos?.find((r) => r.id === 'other')?.changed).toBe(0)
})
