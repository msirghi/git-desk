// "The agent went quiet": files in a repository changed for a while, then nothing for a
// couple of minutes, so the agent has probably finished or is waiting for you. One desktop
// notification per burst of work; clicking it opens the repository's changes.
import { useEffect, useRef, useState } from 'react'
import type { RepoSummary } from '../../shared/types.ts'
import { notifyOn } from './desktopNotify'

const KEY = 'git-desk:notify-quiet'
export const QUIET_MS = 2 * 60_000
/** A burst shorter than this is a save in the editor, not an agent at work. */
const WORK_MS = 20_000

export const quietOn = () => localStorage.getItem(KEY) === '1'
const CHANGED = 'git-desk:quiet-changed'
export const setQuiet = (on: boolean) => {
  localStorage.setItem(KEY, on ? '1' : '0')
  window.dispatchEvent(new Event(CHANGED))
}

export function useAgentQuiet(repos: RepoSummary[] | null) {
  const names = useRef(new Map<string, string>())
  useEffect(() => {
    names.current = new Map((repos ?? []).map((r) => [r.id, r.name]))
  }, [repos])

  // on as soon as it is switched on in Settings
  const [on, setOn] = useState(quietOn)
  useEffect(() => {
    const sync = () => setOn(quietOn())
    window.addEventListener(CHANGED, sync)
    return () => window.removeEventListener(CHANGED, sync)
  }, [])

  useEffect(() => {
    if (!on || !notifyOn()) return
    const work = new Map<string, { first: number; last: number; events: number }>()
    const events = new EventSource('/api/activity')
    events.onmessage = (e) => {
      const id = String(e.data)
      const now = Date.now()
      const w = work.get(id)
      if (!w || now - w.last > QUIET_MS) work.set(id, { first: now, last: now, events: 1 })
      else work.set(id, { ...w, last: now, events: w.events + 1 })
    }
    const timer = setInterval(() => {
      const now = Date.now()
      for (const [id, w] of work) {
        if (now - w.last < QUIET_MS) continue
        work.delete(id)
        if (w.events < 3 || w.last - w.first < WORK_MS) continue
        const n = new Notification(`${names.current.get(id) ?? 'A repository'}: the agent went quiet`, {
          body: 'No file changes for 2 minutes: it has probably finished or is waiting for you.',
          tag: `quiet:${id}`,
          icon: '/icon-192.png',
        })
        n.onclick = () => {
          window.focus()
          location.hash = `/repo/${id}?tab=changes`
          n.close()
        }
      }
    }, 15_000)
    return () => {
      events.close()
      clearInterval(timer)
    }
  }, [on])
}
