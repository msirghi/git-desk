/** A message in the corner. Messages of one tone that come together share one toast. */
export interface Toast {
  id: number
  tone: 'ok' | 'error'
  /** One line each, oldest first. */
  items: string[]
  /** When it last grew: its time on screen starts again then. */
  at: number
}
// Toasts from anywhere (deep components that don't get the desk): useDesk listens.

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
