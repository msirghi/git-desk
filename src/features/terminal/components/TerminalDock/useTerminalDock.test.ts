import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '../../../../lib/api'
import { writeStored } from '../../../../lib/storage'

import { repoFixture } from '../../../../test/fixtures'

import { useTerminalDock } from './useTerminalDock'

vi.mock('../../../../components/terminal/liveTerminal', () => ({ dropTerminal: vi.fn() }))

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

it('reconciles existing terminals, splits the active tab, and hides without closing shells', async () => {
  const repo = repoFixture()
  const first = { id: 't1', repoId: repo.id, title: 'zsh', started: '' }
  const second = { ...first, id: 't2', title: 'zsh 2' }
  writeStored('git-desk:terminal-open', true)
  vi.spyOn(api, 'terminals').mockResolvedValue({ supported: true, terminals: [first] })
  vi.spyOn(api, 'openTerminal').mockResolvedValue(second)
  const close = vi.spyOn(api, 'closeTerminal').mockResolvedValue({ ok: true })
  const onError = vi.fn()
  const { result } = renderHook(() => useTerminalDock({ repo, onError }))
  await waitFor(() => expect(result.current.group?.panes).toEqual(['t1']))
  act(() => result.current.create('split'))
  await waitFor(() => expect(result.current.group?.panes).toEqual(['t1', 't2']))
  act(() => result.current.toggle())
  expect(result.current.open).toBe(false)
  expect(close).not.toHaveBeenCalled()
})
