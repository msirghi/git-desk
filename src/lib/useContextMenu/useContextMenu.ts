// A menu at the pointer on right-click: it closes on a click elsewhere, Esc, scrolling, resizing or
// leaving the window; ↑ ↓ move between its items, and the first one has the focus when it opens.
import { useCallback, useEffect, useRef, useState } from 'react'

export interface MenuAt<T> {
  /** What was right-clicked, as `pick` read it. */
  value: T
  x: number
  y: number
}

/**
 * Opens on a right-click where `pick` finds something (anywhere on the page), and gives the
 * menu's box a ref. `pick` returns null to leave the browser's own menu alone.
 */
export function useContextMenu<T>(pick: (target: HTMLElement) => T | null) {
  const [at, setAt] = useState<MenuAt<T> | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const pickRef = useRef(pick)
  useEffect(() => {
    pickRef.current = pick
  })
  const close = useCallback(() => setAt(null), [])

  useEffect(() => {
    const onMenu = (e: MouseEvent) => {
      if (!(e.target instanceof HTMLElement)) return
      const value = pickRef.current(e.target)
      if (value === null) return
      e.preventDefault()
      setAt({ value, x: e.clientX, y: e.clientY })
    }
    document.addEventListener('contextmenu', onMenu)
    return () => document.removeEventListener('contextmenu', onMenu)
  }, [])

  useEffect(() => {
    if (!at) return
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close()
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const items = [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
      const i = items.indexOf(document.activeElement as HTMLElement)
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key, true)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    document.addEventListener('scroll', close, true)
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      document.removeEventListener('scroll', close, true)
    }
  }, [at, close])

  return { at, box, close }
}

/** Where a menu of this size goes so it stays on screen: up or to the left near an edge. */
export function placeMenu(at: { x: number; y: number }, width: number, height: number) {
  return {
    left: Math.max(8, Math.min(at.x, window.innerWidth - width - 8)),
    top: at.y + height > window.innerHeight - 8 ? Math.max(8, at.y - height) : at.y,
  }
}
