import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { JiraIssue, JiraLinks } from '../../../../../../shared/types/index.ts'

import { TicketMenu } from './TicketMenu'

const issue: JiraIssue = {
  key: 'WEB-42',
  summary: 'Discount codes at checkout',
  status: { name: 'In Progress', category: 'indeterminate' } as JiraIssue['status'],
  type: 'Story',
  priority: 'High',
  assignee: 'me',
  updated: '2026-12-01T10:00:00Z',
  url: 'https://example.atlassian.net/browse/WEB-42',
}

const writeText = vi.fn(() => Promise.resolve())

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  location.hash = ''
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup(links: Record<string, JiraLinks> = {}) {
  render(
    <>
      <button data-ticket="WEB-42">
        <span>WEB-42 Discount codes at checkout</span>
      </button>
      <TicketMenu issues={[issue]} links={links} />
    </>,
  )
  fireEvent.contextMenu(screen.getByText('WEB-42 Discount codes at checkout'))
}

it('opens on a right-click on a ticket and copies its key', async () => {
  setup()
  expect(screen.getByRole('menu', { name: 'WEB-42' })).toBeTruthy()
  await act(async () => fireEvent.click(screen.getByRole('menuitem', { name: /Copy WEB-42/ })))
  expect(writeText).toHaveBeenCalledWith('WEB-42')
  expect(screen.queryByRole('menu')).toBeNull()
})

it('offers the branch and pull request its work is on', () => {
  setup({
    'WEB-42': {
      branches: [{ repoId: 'abcdef1234', repoName: 'acme-web', branch: 'feature/WEB-42', current: true }],
      pulls: [{ host: 'github.com', repo: 'acme/web', number: 128, title: 'x', draft: false, mine: true }],
    },
  })
  fireEvent.click(screen.getByRole('menuitem', { name: /Open pull request #128/ }))
  expect(location.hash).toBe('#/pull/github.com/acme/web/128')
})

it('leaves the browser menu alone elsewhere', () => {
  render(
    <>
      <p>Somewhere else</p>
      <TicketMenu issues={[issue]} links={{}} />
    </>,
  )
  fireEvent.contextMenu(screen.getByText('Somewhere else'))
  expect(screen.queryByRole('menu')).toBeNull()
})
