import { useLayoutEffect, useRef } from 'react'

/**
 * The sticky bar wraps to two rows in a narrow window: its height goes into --bar-h, so
 * each file's header sticks just below it whatever its height.
 */
export function useBarHeight() {
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const root = el.closest<HTMLElement>('[data-review-root]')
    const set = () => root?.style.setProperty('--bar-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return bar
}
