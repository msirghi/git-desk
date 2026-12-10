// ⌘W (Ctrl+W) closes the tab you are on, not the whole window.
//
// Where the browser lets the page see ⌘W, it is simply taken over. Chrome keeps ⌘W for
// itself in many windows: the page never gets the key, only "about to close". Then, when
// ⌘ was held and no other key was pressed with it (so not ⌘R or ⌘Q, whose keys do reach
// the page), the tab closes and the browser asks whether to leave: Esc or Cancel keeps
// Git Desk open.
import { useEffect } from 'react'
import { closeTab, currentTab } from './tabs'

const MODS = new Set(['Meta', 'Control', 'Shift', 'Alt'])

export function useCloseKey() {
  useEffect(() => {
    let held = false
    let other = false
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Meta' || e.key === 'Control') {
        held = true
        other = false
        return
      }
      if (!MODS.has(e.key)) other = true
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === 'KeyW') {
        const key = currentTab()
        if (!key) return
        e.preventDefault()
        e.stopImmediatePropagation()
        closeTab(key)
      }
    }
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'Meta' || e.key === 'Control') held = false
    }
    const reset = () => (held = false)
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!held || other) return
      const key = currentTab()
      if (!key) return
      held = false
      closeTab(key)
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onUp, true)
    window.addEventListener('blur', reset)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onUp, true)
      window.removeEventListener('blur', reset)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [])
}
