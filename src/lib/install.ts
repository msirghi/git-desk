// "Install as an app": Chrome and Edge fire beforeinstallprompt once, early; keep it so a
// button in Settings can open the browser's own install dialog later.
import { useSyncExternalStore } from 'react'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPrompt | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as InstallPrompt
  notify()
})
window.addEventListener('appinstalled', () => {
  deferred = null
  notify()
})

const standalone = () => window.matchMedia('(display-mode: standalone)').matches

export type InstallState = 'installed' | 'available' | 'manual'

function state(): InstallState {
  if (standalone()) return 'installed'
  return deferred ? 'available' : 'manual'
}

export function useInstall(): [InstallState, () => Promise<void>] {
  const s = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), state)
  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    deferred = null
    notify()
  }
  return [s, install]
}
