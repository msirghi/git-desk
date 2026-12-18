import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useTabNavigation } from './useTabNavigation'

const tabs = ['one', 'two', 'three'] as const
function View({ onBack }: { onBack: () => void }) {
  const { tab, setTab, onKeyDown } = useTabNavigation(tabs, onBack)
  return (
    <div role="tablist" onKeyDown={onKeyDown}>
      {tabs.map((item) => (
        <button key={item} role="tab" aria-selected={tab === item} onClick={() => setTab(item)}>
          {item}
        </button>
      ))}
    </div>
  )
}

it('wraps arrow navigation, focuses Home/End destinations, and handles numeric shortcuts', () => {
  const back = vi.fn()
  render(<View onBack={back} />)
  fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowLeft' })
  expect(screen.getByRole('tab', { name: 'three' }).getAttribute('aria-selected')).toBe('true')
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'three' }))
  fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Home' })
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'one' }))
  fireEvent.keyDown(document.body, { key: '2' })
  expect(screen.getByRole('tab', { name: 'two' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.keyDown(document.body, { key: 'u' })
  expect(back).toHaveBeenCalledOnce()
})
