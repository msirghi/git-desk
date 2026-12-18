// Is there a newer Reef, and installing it: the version this server runs, the newest release,
// a check on GitHub on demand, and the update itself (the server swaps the app and restarts).
import { useCallback, useState } from 'react'
import { api, useApi, type ReleaseInfo } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'
import { runUpdate } from '../../../../lib/update'

export interface Update {
  /** What the server knows; null until it answers. */
  info: ReleaseInfo | null
  /** Asking GitHub for the newest release. */
  checking: boolean
  /** Why the last check failed (offline, GitHub out of reach). */
  error: string | null
  updating: boolean
  /** How many checks were made: a changelog can reload on it. */
  checks: number
  check: () => Promise<void>
  update: () => void
}

/** `fresh`: ask GitHub at once, not only the server's last answer. */
export function useUpdate({ fresh = false }: { fresh?: boolean } = {}): Update {
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)
  const [checks, setChecks] = useState(0)
  const first = useApi(() => api.release(fresh), [fresh], { onError: setError })
  const { data: info, setData: setInfo } = first

  const check = useCallback(async () => {
    setChecking(true)
    setError(null)
    try {
      setInfo(await api.release(true))
    } catch (e) {
      // what was known stays; the menu and Settings say why there is no news
      setError(errorText(e))
    }
    setChecks((n) => n + 1)
    setChecking(false)
  }, [setInfo])

  const update = () => {
    if (info?.latest) notify(`Updating to ${info.latest}… Reef restarts and the page reloads.`)
    void runUpdate(setUpdating, (m) => notify(m, 'error'))
  }

  return { info, checking: checking || (fresh && first.loading), error, updating, checks, check, update }
}
