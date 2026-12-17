// Single-key shortcuts for a page. They don't fire while you type, with a modifier held,
// or while a dialog is open. Letters work on any keyboard layout.
import { useEffect, useLayoutEffect, useRef } from 'react'

export function usePageKeys(keys: Record<string, () => void>) {
  const latest = useRef(keys)
  useLayoutEffect(() => {
    latest.current = keys
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable], [role="dialog"]')) return
      if (document.querySelector('[role="dialog"]')) return
      // by the character, else by the key's place (t is "е" on a Russian layout)
      const letter = /^Key([A-Z])$/.exec(e.code)?.[1]
      const latin = /^[a-z]$/i.test(e.key)
      const byPlace = letter && !latin ? (e.shiftKey ? letter : letter.toLowerCase()) : undefined
      const key = e.shiftKey && /^[a-z]$/.test(e.key) ? e.key.toUpperCase() : e.key
      const fn = latest.current[key] ?? (byPlace ? latest.current[byPlace] : undefined)
      if (!fn) return
      e.preventDefault()
      fn()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
