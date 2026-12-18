import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { PullLists, PullRequest } from '../../../../../shared/types/index.ts'

import { PullContextMenu } from '.'
import { PullRow } from '../PullRow'

const pull = (over: Partial<PullRequest> = {}): PullRequest => ({
  host: 'github.com',
  repo: 'example/reef',
  number: 42,
  title: 'Add the pull request menu',
  url: 'https://github.com/example/reef/pull/42',
  author: 'someone',
  draft: false,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
  additions: 10,
  deletions: 2,
  changedFiles: 3,
  headRef: 'feat/pull-menu',
  baseRef: 'main',
  headSha: 'abc1234',
  checks: null,
  review: null,
  conflict: false,
  comments: 0,
  unresolved: 0,
  talk: 0,
  lastBy: null,
  ...over,
})

const lists = (p: PullRequest): PullLists => ({
  login: 'me',
  reviewRequested: [p],
  reviewed: [],
  mine: [],
  fetchedAt: '2026-12-02T10:00:00Z',
})

const writeText = vi.fn(() => Promise.resolve())

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  location.hash = ''
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup(p = pull()) {
  render(
    <>
      <ul>
        <PullRow pull={p} />
      </ul>
      <PullContextMenu pulls={lists(p)} />
    </>,
  )
  fireEvent.contextMenu(screen.getByRole('link'), { clientX: 20, clientY: 30 })
  return screen.getByRole('menu', { name: 'example/reef#42' })
}

it('opens on a right-click on a pull request row, with the first item focused', () => {
  setup()
  const items = screen.getAllByRole('menuitem')
  expect(items.map((i) => i.textContent?.trim())).toEqual([
    'Open in Reef',
    'Open on GitHub',
    'Copy link',
    'Copy branch namefeat/pull-menu',
    'Copy #42',
    'Copy title',
  ])
  expect(document.activeElement).toBe(items[0])
})

it('leaves the browser menu alone outside pull request rows', () => {
  render(
    <>
      <p>elsewhere</p>
      <PullContextMenu pulls={lists(pull())} />
    </>,
  )
  fireEvent.contextMenu(screen.getByText('elsewhere'))
  expect(screen.queryByRole('menu')).toBeNull()
})

it('moves with the arrow keys and closes on Escape', () => {
  setup()
  const items = screen.getAllByRole('menuitem')
  fireEvent.keyDown(document, { key: 'ArrowDown' })
  expect(document.activeElement).toBe(items[1])
  fireEvent.keyDown(document, { key: 'ArrowUp' })
  fireEvent.keyDown(document, { key: 'ArrowUp' })
  expect(document.activeElement).toBe(items[items.length - 1])
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('menu')).toBeNull()
})

it('copies the link, the branch, the number and the title', async () => {
  for (const [label, text] of [
    ['Copy link', 'https://github.com/example/reef/pull/42'],
    ['Copy branch name', 'feat/pull-menu'],
    ['Copy #42', 'example/reef#42'],
    ['Copy title', 'Add the pull request menu'],
  ]) {
    setup()
    await act(async () => fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(`^${label}`) })))
    expect(writeText).toHaveBeenLastCalledWith(text)
    expect(screen.queryByRole('menu')).toBeNull()
    cleanup()
  }
})

it('opens the pull request on GitHub and in Reef', () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  setup()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Open on GitHub' }))
  expect(open).toHaveBeenCalledWith('https://github.com/example/reef/pull/42', '_blank', 'noopener,noreferrer')
  cleanup()
  setup()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Open in Reef' }))
  expect(location.hash).toBe('#/pull/github.com/example/reef/42')
})

it('opens the local copy when there is one', () => {
  setup(pull({ localRepoId: '0123456789' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Open the local repository' }))
  expect(location.hash).toBe('#/repo/0123456789?tab=branches')
})
