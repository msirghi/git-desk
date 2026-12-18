import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '../../../../lib/api'
import { jiraApi } from '../../../../lib/jira'

import { GlobalSearch } from '.'
import { repoFixture } from '../../../../test/fixtures'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

it('ranks exact repository matches first and picks them with Enter', async () => {
  vi.spyOn(jiraApi, 'settings').mockRejectedValue(new Error('not configured'))
  vi.spyOn(api, 'search').mockResolvedValue([])
  vi.spyOn(api, 'codeSearch').mockResolvedValue([])
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: vi.fn(), configurable: true })
  try {
    const onOpenRepo = vi.fn()
    const onDone = vi.fn()
    render(
      <GlobalSearch
        repos={[repoFixture('reef-tools'), repoFixture('reef')]}
        pulls={null}
        onOpenRepo={onOpenRepo}
        onPick={vi.fn()}
        onDone={onDone}
      />,
    )
    const input = screen.getByRole('combobox')
    fireEvent.change(input, { target: { value: 'reef' } })
    expect(screen.getAllByRole('option')[0].textContent).toContain('reef')
    expect(screen.getAllByRole('option')[0].textContent).not.toContain('reef-tools')
    await waitFor(() => expect(api.search).toHaveBeenCalledWith('reef'))
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onOpenRepo).toHaveBeenCalledWith('reef')
    expect(onDone).toHaveBeenCalledOnce()
    expect((input as HTMLInputElement).value).toBe('')
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  }
})

it('keeps commit results when only the code search fails', async () => {
  vi.spyOn(jiraApi, 'settings').mockRejectedValue(new Error('not configured'))
  vi.spyOn(api, 'search').mockResolvedValue([])
  const codeSearch = vi.spyOn(api, 'codeSearch').mockRejectedValue(new Error('code search failed'))
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: vi.fn(), configurable: true })
  try {
    render(<GlobalSearch repos={[]} pulls={null} onOpenRepo={vi.fn()} onPick={vi.fn()} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'needle' } })
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('code search failed')
    expect(screen.getByText('No commit matches “needle”.')).toBeTruthy()

    codeSearch.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(api.search).toHaveBeenCalledOnce()
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  }
})
