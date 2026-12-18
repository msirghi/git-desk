import { useState, type KeyboardEvent } from 'react'
import { usePageKeys } from '../usePageKeys'

/** Shared keyboard behavior for a tablist: arrow keys wrap, Home/End jump, and 1–N select a tab. */
export function useTabNavigation<T extends string>(tabs: readonly T[], onBack: () => void) {
  const [tab, setTab] = useState(tabs[0])
  usePageKeys({
    ...Object.fromEntries(tabs.map((item, index) => [String(index + 1), () => setTab(item)])),
    u: onBack,
  })

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const index = tabs.indexOf(tab)
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1
    if (next < 0) return
    event.preventDefault()
    setTab(tabs[next])
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }

  return { tab, setTab, onKeyDown }
}
