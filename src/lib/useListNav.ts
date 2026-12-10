// Moving through a list with the keyboard: ↑ ↓ (or j k) go to the previous / next row,
// Home / End to the first / last, Enter or Space opens the row (rows are buttons or links).
// Only one row is in the Tab order at a time, so Tab leaves the list instead of walking it.
// A page's main list also takes ↓ / j when nothing has the focus yet.
import { useEffect, useState } from 'react'

const ROW = '[data-nav]'

const typing = (el: Element | null) => !!el?.closest('input, textarea, select, [contenteditable]')

function rows(box: HTMLElement): HTMLElement[] {
  return [...box.querySelectorAll<HTMLElement>(ROW)].filter(
    (r) => r.offsetParent !== null && !r.hasAttribute('disabled'),
  )
}

/** Keeps exactly one row tabbable: the focused one, else the first. */
function roving(box: HTMLElement, current?: HTMLElement) {
  const list = rows(box)
  const keep = current && list.includes(current) ? current : (list.find((r) => r.tabIndex === 0) ?? list[0])
  for (const r of list) r.tabIndex = r === keep ? 0 : -1
}

export function useListNav<T extends HTMLElement = HTMLElement>(opts: { primary?: boolean } = {}) {
  // A callback ref: the list may appear only after its data loads.
  const [box, setBox] = useState<T | null>(null)
  const primary = !!opts.primary

  useEffect(() => {
    if (!box) return
    roving(box)
    const mo = new MutationObserver(() => roving(box, document.activeElement as HTMLElement))
    mo.observe(box, { childList: true, subtree: true })

    const move = (from: HTMLElement | null, key: string): boolean => {
      const list = rows(box)
      if (!list.length) return false
      const i = from ? list.indexOf(from) : -1
      const next =
        key === 'Home'
          ? 0
          : key === 'End'
            ? list.length - 1
            : key === 'ArrowDown' || key === 'j'
              ? Math.min(list.length - 1, i + 1)
              : Math.max(0, i < 0 ? 0 : i - 1)
      list[next].focus()
      list[next].scrollIntoView({ block: 'nearest' })
      roving(box, list[next])
      return true
    }
    const KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'j', 'k']

    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !KEYS.includes(e.key)) return
      // ↓ in the list's filter box goes to the first row
      if (e.key === 'ArrowDown' && (e.target as HTMLElement).matches('input[data-list-filter]')) {
        if (move(null, 'Home')) e.preventDefault()
        return
      }
      const row = (e.target as HTMLElement).closest<HTMLElement>(ROW)
      if (!row || !box.contains(row)) return
      if (move(row, e.key)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const onFocus = (e: FocusEvent) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>(ROW)
      if (row && box.contains(row)) roving(box, row)
    }
    // Nothing focused yet: ↓ / j start on the main list.
    const onPage = (e: KeyboardEvent) => {
      if (!primary || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (e.key !== 'ArrowDown' && e.key !== 'j') return
      const active = document.activeElement
      if (active && active !== document.body && active !== document.documentElement) return
      if (document.querySelector('[role="dialog"]') || typing(active)) return
      if (move(null, 'Home')) e.preventDefault()
    }
    box.addEventListener('keydown', onKey)
    box.addEventListener('focusin', onFocus)
    window.addEventListener('keydown', onPage)
    return () => {
      mo.disconnect()
      box.removeEventListener('keydown', onKey)
      box.removeEventListener('focusin', onFocus)
      window.removeEventListener('keydown', onPage)
    }
  }, [box, primary])

  return setBox
}
