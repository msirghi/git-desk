// Keys that work on every page: ⌘U search, ⇧⌫ back to the start page, "g" then a letter to go
// somewhere (g h start page, g t your to-dos, g p pull requests, g i issues, g d deployments,
// g s settings), ? every shortcut on one sheet,
// and the tabs: ⇧1…⇧9 a tab by its place, ⇧← ⇧→ the previous or next, ⇧W close it.
// They don't fire while you type in a field or while a dialog is open.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { closeTab, currentTab, goTab, stepTab } from './tabs'

export type Place = 'home' | 'todo' | 'pulls' | 'issues' | 'deployments' | 'settings' | 'search' | 'keys'

const AFTER_G: Record<string, Place> = {
  h: 'home',
  t: 'todo',
  p: 'pulls',
  i: 'issues',
  d: 'deployments',
  s: 'settings',
}

export function useGlobalKeys(go: (place: Place) => void) {
  const latest = useRef(go)
  useLayoutEffect(() => {
    latest.current = go
  })
  useEffect(() => {
    let g = 0
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      // ⌘U (Ctrl+U): the search, from anywhere, in a field too
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === 'KeyU') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!document.querySelector('[role="dialog"]')) latest.current('search')
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]') || document.querySelector('[role="dialog"]')) return
      if (e.shiftKey) {
        // e.code: ⇧1 is "!" (or another sign) as a key, on every layout
        const digit = /^Digit([1-9])$/.exec(e.code)?.[1]
        const act =
          e.key === 'Backspace'
            ? () => latest.current('home')
            : digit
              ? () => goTab(Number(digit) - 1)
              : e.key === 'ArrowRight'
                ? () => stepTab(1)
                : e.key === 'ArrowLeft'
                  ? () => stepTab(-1)
                  : e.code === 'KeyW'
                    ? () => {
                        const key = currentTab()
                        if (key) closeTab(key)
                      }
                    : null
        if (act) {
          e.preventDefault()
          e.stopImmediatePropagation()
          act()
          return
        }
      }
      // ?: the sheet of shortcuts (a review shows its own list instead)
      if (e.key === '?' && !document.querySelector('[data-review-root]')) {
        e.preventDefault()
        e.stopImmediatePropagation()
        latest.current('keys')
        return
      }
      if (g && Date.now() - g < 1200 && AFTER_G[e.key]) {
        e.preventDefault()
        e.stopImmediatePropagation()
        g = 0
        latest.current(AFTER_G[e.key])
        return
      }
      g = e.key === 'g' && !e.shiftKey ? Date.now() : 0
    }
    // capture: "g p" must not also run a page's own "p"
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
}
