import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { Review } from '.'
import { fileFixture } from '../../../../test/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('folds files by review status and allows toggling and marking them independently', () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  const onViewed = vi.fn()
  const files = [fileFixture('src/index.ts'), fileFixture('src/reviewed.ts', true)]
  render(<Review files={files} onViewed={onViewed} keys={false} />)
  const first = screen.getByRole('button', { name: 'src/index.ts', expanded: true })
  const second = screen.getByRole('button', { name: 'src/reviewed.ts', expanded: false })
  expect(first.getAttribute('aria-expanded')).toBe('true')
  expect(second.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(second)
  expect(second.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(screen.getAllByRole('button', { name: 'Viewed' })[0])
  expect(onViewed).toHaveBeenCalledWith(files[0], true)
  expect(first.getAttribute('aria-expanded')).toBe('false')
})
