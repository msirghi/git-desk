import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { TodoRow } from '.'

it('saves an edit on blur, discards Escape, and marks the to-do done', () => {
  const todo = { id: '1', text: 'Review changes', done: false, createdAt: '' }
  const run = vi.fn(async () => {})
  render(<TodoRow todo={todo} run={run} />)
  fireEvent.click(screen.getByRole('button', { name: todo.text }))
  const input = screen.getByRole('textbox', { name: 'To-do' })
  fireEvent.change(input, { target: { value: 'Updated' } })
  fireEvent.blur(input)
  expect(run).toHaveBeenCalledWith({ op: 'update', id: '1', text: 'Updated' })
  fireEvent.click(screen.getByRole('button', { name: todo.text }))
  const second = screen.getByRole('textbox', { name: 'To-do' })
  fireEvent.change(second, { target: { value: 'Discarded' } })
  fireEvent.keyDown(second, { key: 'Escape' })
  expect(run).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('checkbox'))
  expect(run).toHaveBeenCalledWith({ op: 'update', id: '1', done: true })
})
