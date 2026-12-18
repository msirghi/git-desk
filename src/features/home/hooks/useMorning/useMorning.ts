import { useEffect, useState } from 'react'
import type { JiraIssue } from '../../../../../shared/types/index.ts'
import { jiraApi } from '../../../../lib/jira'
import { asString, readStored, writeStored } from '../../../../lib/storage'

const KEY = 'git-desk:last-seen'
/** Away this long, and the start page says what happened meanwhile. */
const AWAY = 3 * 3600_000

/** When you last had the start page open, read once, and how long ago that was. */
function readSince(): { since: string | null; now: number } {
  const now = Date.now()
  const since = readStored<string | null>(KEY, null, { parse: asString })
  return { since: since && now - Date.parse(since) > AWAY ? since : null, now }
}

export function useMorning(jira: boolean) {
  const [{ since, now }] = useState(readSince)
  const [hidden, setHidden] = useState(false)
  const [tickets, setTickets] = useState<JiraIssue[] | null>(null)

  // this visit counts as seen; the summary stays until you close it or leave
  useEffect(() => {
    writeStored(KEY, new Date(now).toISOString())
    const mark = () => writeStored(KEY, new Date().toISOString())
    window.addEventListener('pagehide', mark)
    return () => window.removeEventListener('pagehide', mark)
  }, [now])

  useEffect(() => {
    if (!since || !jira) return
    jiraApi.mine('open').then(
      (r) => setTickets(r.issues.filter((i) => i.updated > since)),
      () => setTickets([]),
    )
  }, [since, jira])

  return { since: hidden ? null : since, now, tickets, hide: () => setHidden(true) }
}
