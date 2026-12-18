import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { SubmitPanel } from '.'

it('allows an empty approval but requires content for comments and requests for changes', () => {
  const onSubmit = vi.fn()
  const props = {
    drafts: { body: '', comments: [] },
    mine: false,
    busy: null,
    onBody: vi.fn(),
    onSubmit,
    onClose: vi.fn(),
  }
  const { rerender } = render(<SubmitPanel {...props} />)
  expect((screen.getByRole('button', { name: 'Comment' }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByRole('button', { name: 'Request changes' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
  expect(onSubmit).toHaveBeenCalledWith('APPROVE')
  rerender(<SubmitPanel {...props} drafts={{ body: 'Please fix', comments: [] }} />)
  fireEvent.click(screen.getByRole('button', { name: 'Request changes' }))
  expect(onSubmit).toHaveBeenCalledWith('REQUEST_CHANGES')
  rerender(<SubmitPanel {...props} mine />)
  expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
})
