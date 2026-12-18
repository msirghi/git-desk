import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'

import type { RepoSummary } from '../../../../../shared/types/index.ts'

import { RepoContextMenu } from './RepoContextMenu'

const repo = { id: 'abcdef1234', name: 'acme-web', branch: 'main', changed: 0 } as RepoSummary

beforeEach(() => localStorage.clear())
afterEach(cleanup)

function rightClick() {
  fireEvent.contextMenu(screen.getByText('acme-web link'))
}

it('hides a repository from its menu, and shows it again', () => {
  render(
    <>
      <a href={`#/repo/${repo.id}`}>acme-web link</a>
      <RepoContextMenu repos={[repo]} />
    </>,
  )
  rightClick()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Hide' }))
  expect(screen.queryByRole('menu')).toBeNull()
  expect(JSON.parse(localStorage.getItem('git-desk:hidden-repos') ?? '[]')).toEqual([repo.id])

  rightClick()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Show again' }))
  expect(JSON.parse(localStorage.getItem('git-desk:hidden-repos') ?? '[]')).toEqual([])
})
