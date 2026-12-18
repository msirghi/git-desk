import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { api } from './api'
import { useApi } from './useApi'

interface Pending {
  url: string
  signal: AbortSignal | undefined
  answer: (body: unknown, status?: number) => void
}

/** A fetch whose answers the test gives, one by one, in any order. */
function fakeFetch() {
  const pending: Pending[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const signal = init?.signal ?? undefined
      return new Promise<Response>((resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        pending.push({
          url,
          signal,
          answer: (body, status = 200) => resolve(new Response(JSON.stringify(body), { status })),
        })
      })
    }),
  )
  return pending
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useApi', () => {
  it('loads, then shows the answer', async () => {
    const pending = fakeFetch()
    const { result } = renderHook(() => useApi(() => api.tags('r1'), ['r1']))

    expect(result.current).toMatchObject({ data: null, loading: true, error: null })
    expect(pending[0].url).toBe('/api/repos/r1/tags')

    await act(async () => pending[0].answer([{ name: 'v1' }]))
    expect(result.current).toMatchObject({ data: [{ name: 'v1' }], loading: false, error: null })
  })

  it('cancels the old request when the inputs change, and never shows its answer', async () => {
    const pending = fakeFetch()
    const { result, rerender } = renderHook(({ id }) => useApi(() => api.tags(id), [id]), {
      initialProps: { id: 'old' },
    })
    rerender({ id: 'new' })

    expect(pending.map((p) => p.url)).toEqual(['/api/repos/old/tags', '/api/repos/new/tags'])
    expect(pending[0].signal?.aborted).toBe(true)

    await act(async () => pending[1].answer(['new']))
    pending[0].answer(['old']) // too late: already cancelled
    await act(async () => {})
    expect(result.current.data).toEqual(['new'])
  })

  it('cancels the request when the component goes away', () => {
    const pending = fakeFetch()
    const { unmount } = renderHook(() => useApi(() => api.tags('r1'), ['r1']))
    unmount()
    expect(pending[0].signal?.aborted).toBe(true)
  })

  it("shows the server's error and keeps the last data", async () => {
    const pending = fakeFetch()
    const { result } = renderHook(() => useApi(() => api.tags('r1'), ['r1']))
    await act(async () => pending[0].answer(['v1']))

    act(() => result.current.reload())
    expect(result.current.loading).toBe(true)
    await act(async () => pending[1].answer({ error: 'Not a git repository' }, 422))

    expect(result.current).toMatchObject({ data: ['v1'], error: 'Not a git repository', loading: false })
  })

  it('loads nothing while the request is null', async () => {
    const pending = fakeFetch()
    const { result, rerender } = renderHook(({ id }) => useApi(id ? () => api.tags(id) : null, [id]), {
      initialProps: { id: '' },
    })
    expect(result.current.loading).toBe(false)
    expect(pending).toHaveLength(0)

    rerender({ id: 'r1' })
    await waitFor(() => expect(pending).toHaveLength(1))
  })

  it('setData replaces what is shown', async () => {
    const pending = fakeFetch()
    const { result } = renderHook(() => useApi(() => api.tags('r1'), ['r1']))
    await act(async () => pending[0].answer(['v1']))

    act(() => result.current.setData((list) => [...(list ?? []), 'v2'] as never))
    expect(result.current.data).toEqual(['v1', 'v2'])
  })
})

describe('useApi onError', () => {
  it('is told the message of a failed request', async () => {
    const pending = fakeFetch()
    const onError = vi.fn()
    renderHook(() => useApi(() => api.tags('r1'), ['r1'], { onError }))
    await act(async () => pending[0].answer({ error: 'Repository not found' }, 422))
    expect(onError).toHaveBeenCalledWith('Repository not found')
  })
})
