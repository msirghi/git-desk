// A pull request's state on GitHub: ready for review, back to draft, closed, reopened.
import { useState } from 'react'
import { api, type PullKey } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'

/** Draft → ready, back to draft, close, reopen: `busy` while GitHub works on it. */
export type PullStateChange = 'ready' | 'draft' | 'close' | 'reopen'

export function usePullState(pr: PullKey, onChange: () => void) {
  const [busy, setBusy] = useState(false)
  const done: Record<PullStateChange, string> = {
    ready: `#${pr.number} is ready for review`,
    draft: `#${pr.number} is a draft again`,
    close: `Closed #${pr.number}`,
    reopen: `Reopened #${pr.number}`,
  }
  const go = async (to: PullStateChange) => {
    setBusy(true)
    try {
      await api.pullState(pr, to)
      notify(done[to])
      onChange()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return { busy, go }
}
