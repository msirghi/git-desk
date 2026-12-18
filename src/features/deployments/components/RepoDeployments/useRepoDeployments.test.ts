import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '../../../../lib/api'

import { repoFixture } from '../../../../test/fixtures'

import { useRepoDeployments } from './useRepoDeployments'

afterEach(() => vi.restoreAllMocks())

it('retries a failed deployment request and forwards the forced refresh flag', async () => {
  const repo = repoFixture()
  const data = {
    repoId: repo.id,
    name: repo.name,
    host: 'github.com',
    repo: 'example/reef',
    url: 'https://github.com/example/reef',
    base: 'main',
    envs: [],
  }
  const request = vi
    .spyOn(api, 'repoDeployments')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(data)
  const { result } = renderHook(() => useRepoDeployments(repo))
  await waitFor(() => expect(result.current.error).toBe('offline'))
  act(() => result.current.refresh())
  await waitFor(() => expect(result.current.data).toEqual(data))
  expect(result.current.error).toBeNull()
  expect(request.mock.calls).toEqual([
    [repo.id, false],
    [repo.id, true],
  ])
})
