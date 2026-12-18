import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import type { BranchTest } from '../../../../../shared/types/index.ts'

import { api } from '../../../../lib/api'

import { planFixture, repoFixture } from '../../../../test/fixtures'

import { useBranchTestDialog } from './useBranchTestDialog'

afterEach(() => vi.restoreAllMocks())

it('fills the form only from the current scope, and updates the address in the task', async () => {
  const initial = planFixture('branch')
  const latest = planFixture('branch', 'http://localhost:4000')
  let respond!: (plan: BranchTest) => void
  vi.spyOn(api, 'branchTest')
    .mockResolvedValueOnce(initial)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          respond = resolve
        }),
    )
    .mockResolvedValueOnce(latest)
  const { result } = renderHook(() =>
    useBranchTestDialog({
      repo: repoFixture(),
      model: '',
      onStarted: vi.fn(),
      onClose: vi.fn(),
    }),
  )
  await waitFor(() => expect(result.current.url).toBe(initial.url))
  act(() => result.current.changeScope('uncommitted'))
  act(() => result.current.changeScope('branch'))
  await waitFor(() => expect(result.current.url).toBe(latest.url))
  await act(async () => respond(planFixture('uncommitted', 'http://localhost:5000')))
  expect(result.current.url).toBe(latest.url)
  act(() => result.current.changeUrl('http://localhost:6000'))
  expect(result.current.prompt).toContain('http://localhost:6000')
  expect(result.current.prompt).not.toContain(latest.url)
})

it('keeps the dialog available to retry a failed plan request', async () => {
  const plan = planFixture('branch')
  vi.spyOn(api, 'branchTest').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(plan)
  const onClose = vi.fn()
  const { result } = renderHook(() =>
    useBranchTestDialog({
      repo: repoFixture(),
      model: '',
      onStarted: vi.fn(),
      onClose,
    }),
  )
  await waitFor(() => expect(result.current.error).toBe('offline'))
  expect(onClose).not.toHaveBeenCalled()
  act(() => result.current.reload())
  await waitFor(() => expect(result.current.plan).toEqual(plan))
  expect(result.current.error).toBeNull()
})
