// Updating from the page: the server swaps the app and restarts itself.
import { api } from './api'

/** Updates, waits for the server to come back on the new version, then reloads the page. */
export async function runUpdate(setUpdating: (v: boolean) => void, onError: (message: string) => void) {
  setUpdating(true)
  try {
    const { version } = await api.update()
    // The server restarts on the new version: wait for it, then reload.
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 1000))
      const now = await api.release().catch(() => null)
      if (now?.current === version) return location.reload()
    }
    onError('Updated, but the app did not come back. Run git-desk in the terminal.')
  } catch (e) {
    onError(e instanceof Error ? e.message : String(e))
  }
  setUpdating(false)
}
