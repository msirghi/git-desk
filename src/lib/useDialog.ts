// What every dialog does for the keyboard: the focus goes inside (the field marked
// autoFocus, else the first control), Tab stays inside, Esc closes, and when it closes
// the focus goes back to what opened it. Esc works wherever the focus is (a click on text
// or a button that went away leaves it on the page): open dialogs form a stack, and Esc
// closes the top one only.
import { useEffect, useLayoutEffect, useRef } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const open: HTMLElement[] = []

export function useDialog<T extends HTMLElement = HTMLDivElement>(onClose: () => void) {
  const ref = useRef<T>(null)
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const box = ref.current
    if (!box) return
    const opener = document.activeElement as HTMLElement | null
    const focusables = () =>
      [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      )
    if (!box.contains(document.activeElement)) (focusables()[0] ?? box).focus()

    open.push(box)
    const onKey = (e: KeyboardEvent) => {
      if (open[open.length - 1] !== box) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close.current()
        return
      }
      if (e.key !== 'Tab') return
      const list = focusables()
      if (!list.length) return e.preventDefault()
      const first = list[0]
      const last = list[list.length - 1]
      // the focus fell out of the dialog: Tab brings it back in
      if (!box.contains(document.activeElement)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      open.splice(open.indexOf(box), 1)
      // back to the button that opened it, if it is still on the page
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  return ref
}
