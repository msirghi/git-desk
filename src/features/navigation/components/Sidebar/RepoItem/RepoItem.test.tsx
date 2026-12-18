import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { RepoItem } from '.'
import { repoFixture } from '../../../../../test/fixtures'

it('announces the active repository and toggles its worktree group', () => {
  const toggle = vi.fn()
  render(<RepoItem r={{ ...repoFixture(), changed: 2 }} active open={false} onToggle={toggle} />)
  const link = screen.getByRole('link', { name: 'reef' })
  expect(link.getAttribute('aria-current')).toBe('page')
  expect(link.getAttribute('title')).toContain('2 uncommitted files')
  fireEvent.click(screen.getByTitle('Show the worktrees'))
  expect(toggle).toHaveBeenCalledOnce()
})
