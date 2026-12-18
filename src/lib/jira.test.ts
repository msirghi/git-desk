import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { JiraSettings } from '../../shared/types/index.ts'
import { reloadJira, useJiraState } from './jira'

const settings: JiraSettings = {
  site: 'https://example.atlassian.net',
  email: 'test@example.invalid',
  hasToken: true,
  tokenIn: 'keychain',
  scoped: false,
  projects: [],
  moves: { start: 'In Progress', pull: 'In Review', merge: 'Done' },
  branchFormat: '{key}-{slug}',
  commitKey: true,
}

afterEach(() => vi.unstubAllGlobals())

it('allows retry after the first settings request fails and ignores a late answer after saving', async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(Response.json(settings))
  vi.stubGlobal('fetch', fetcher)
  const { result } = renderHook(() => useJiraState())
  await waitFor(() => expect(result.current.error).toBe('offline'))
  act(() => reloadJira())
  await waitFor(() => expect(result.current.settings).toEqual(settings))
  expect(result.current.error).toBeNull()

  let respond!: (response: Response) => void
  fetcher.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        respond = resolve
      }),
  )
  act(() => reloadJira())
  const updated = { ...settings, hasToken: false }
  act(() => reloadJira(updated))
  await act(async () => respond(Response.json(settings)))
  expect(result.current.settings).toEqual(updated)
})
