// Where a terminal shows: the live terminal (see liveTerminal.ts) is put into this box and
// follows its size; leaving the page takes it out without ending it.
import { useEffect, useRef } from 'react'
import { uiScale } from '../../../../lib/appearance'
import { live, liveTerminal } from '../../utils/liveTerminal'

export function TerminalView({
  id,
  focused,
  focusTick,
  onFocus,
  onExit,
}: {
  id: string
  /** This one has the keyboard (in the tab shown). */
  focused: boolean
  /** Changes when the focused terminal should take the keyboard again. */
  focusTick: number
  /** You clicked into it or tabbed to it. */
  onFocus: () => void
  /** The shell has ended and a key was pressed: close it. */
  onExit: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const onExitRef = useRef(onExit)
  const onFocusRef = useRef(onFocus)
  useEffect(() => {
    onFocusRef.current = onFocus
    onExitRef.current = onExit
  })

  // put the terminal here (made the first time), and follow this place's size
  useEffect(() => {
    const el = box.current
    if (!el) return
    const entry = liveTerminal(id)
    entry.onFocus = () => onFocusRef.current()
    entry.onExit = () => onExitRef.current()
    el.appendChild(entry.host)
    let frame = 0
    const fitNow = () => {
      if (el.offsetWidth && el.offsetHeight) entry.fit.fit()
    }
    fitNow()
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fitNow)
    })
    observer.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      // the terminal goes on; only this place is gone
      if (entry.host.parentElement === el) entry.host.remove()
      entry.onFocus = () => {}
      entry.onExit = () => {}
    }
  }, [id])

  useEffect(() => {
    if (!focused) return
    const entry = live.get(id)
    if (!entry) return
    if (box.current?.offsetWidth) entry.fit.fit()
    entry.t.focus()
  }, [id, focused, focusTick])

  return (
    <div
      ref={box}
      className="absolute inset-0 py-1 pl-2"
      // The interface zoom (Settings) would blur xterm's canvas and shift the mouse:
      // undo it here and scale the font instead.
      style={{ zoom: 100 / uiScale() }}
    />
  )
}
