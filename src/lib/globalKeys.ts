// Keys that work on every page: ⇧⌫ back to the start page, and "g" then a letter to go
// somewhere (g h start page, g t your to-dos, g p pull requests, g i issues, g s settings).
// They don't fire while you type in a field or while a dialog is open.
import { useEffect, useLayoutEffect, useRef } from 'react'

export type Place = 'home' | 'todo' | 'pulls' | 'issues' | 'settings'

const AFTER_G: Record<string, Place> = { h: 'home', t: 'todo', p: 'pulls', i: 'issues', s: 'settings' }

export function useGlobalKeys(go: (place: Place) => void) {
  const latest = useRef(go)
  useLayoutEffect(() => {
    latest.current = go
  })
  useEffect(() => {
    let g = 0
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]') || document.querySelector('[role="dialog"]')) return
      if (e.key === 'Backspace' && e.shiftKey) {
        e.preventDefault()
        latest.current('home')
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
