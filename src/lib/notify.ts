// Toasts from anywhere (deep components that don't get the desk): useDesk listens.
import type { Toast } from '../useDesk'

const EVENT = 'git-desk:toast'

export function notify(text: string, tone: Toast['tone'] = 'ok') {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { text, tone } }))
}

export function onNotify(fn: (text: string, tone: Toast['tone']) => void) {
  const h = (e: Event) => {
    const d = (e as CustomEvent<{ text: string; tone: Toast['tone'] }>).detail
    fn(d.text, d.tone)
  }
  window.addEventListener(EVENT, h)
  return () => window.removeEventListener(EVENT, h)
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
