// A menu at the pointer on right-click: it closes on a click elsewhere, Esc, scrolling, resizing or
// leaving the window; ↑ ↓ move between its items, and the first one has the focus when it opens.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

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

  // placed by its real size before it is painted, and again when its content changes
  useLayoutEffect(() => {
    const el = box.current
    if (!at || !el) return
    const place = () => {
      const r = el.getBoundingClientRect()
      // the interface zoom (Settings → Appearance): the page's own pixels are this much bigger
      const zoom = el.offsetWidth ? r.width / el.offsetWidth : 1
      const p = fitMenu(at, r, { width: window.innerWidth, height: window.innerHeight })
      el.style.left = `${p.left / zoom}px`
      el.style.top = `${p.top / zoom}px`
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(place)
    watch.observe(el)
    return () => watch.disconnect()
  }, [at])

  return { at, box, close }
}

/** Where a menu of this size goes, in screen pixels: below the pointer, else above it; never off screen. */
export function fitMenu(
  at: { x: number; y: number },
  size: { width: number; height: number },
  screen: { width: number; height: number },
) {
  const below = at.y + size.height <= screen.height - 8
  return {
    left: Math.max(8, Math.min(at.x, screen.width - size.width - 8)),
    top: below ? at.y : Math.max(8, Math.min(at.y, screen.height - 8) - size.height),
  }
}
