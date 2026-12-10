// Desktop notifications about pull requests: someone asked for your review, checks
// failed or passed on yours, a reviewer approved or asked for changes. Compared with what was
// seen last time, so each event notifies once.
import type { PullLists, PullRequest } from '../../shared/types.ts'

const ON = 'git-desk:notify'
const SEEN = 'git-desk:notify-seen'

interface Seen {
  requested: string[]
  mine: Record<string, { checks: PullRequest['checks']; review: PullRequest['review'] }>
}

const keyOf = (p: PullRequest) => `${p.host}/${p.repo}#${p.number}`

export const notifySupported = () => typeof Notification !== 'undefined'
export const notifyOn = () =>
  notifySupported() && localStorage.getItem(ON) === '1' && Notification.permission === 'granted'

export async function setNotify(on: boolean): Promise<boolean> {
  if (!on) {
    localStorage.removeItem(ON)
    return false
  }
  if (!notifySupported()) return false
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') return false
  localStorage.setItem(ON, '1')
  return true
}

function show(title: string, body: string, p: PullRequest) {
  const n = new Notification(title, { body, tag: keyOf(p) + title, icon: '/icon-192.png' })
  n.onclick = () => {
    window.focus()
    location.hash = `/pull/${p.host}/${p.repo}/${p.number}`
    n.close()
  }
}

export function notifyPulls(lists: PullLists) {
  const now: Seen = {
    requested: lists.reviewRequested.map(keyOf),
    mine: Object.fromEntries(lists.mine.map((p) => [keyOf(p), { checks: p.checks, review: p.review }])),
  }
  const raw = localStorage.getItem(SEEN)
  localStorage.setItem(SEEN, JSON.stringify(now))
  // First look (or notifications off): remember the state, notify nothing.
  if (!raw || !notifyOn()) return
  let before: Seen
  try {
    before = JSON.parse(raw) as Seen
  } catch {
    return
  }
  for (const p of lists.reviewRequested)
    if (!before.requested.includes(keyOf(p)))
      show('Review requested', `${p.title}\n${p.repo}#${p.number} · ${p.author}`, p)
  for (const p of lists.mine) {
    const was = before.mine[keyOf(p)]
    if (!was) continue
    if (p.checks === 'failure' && was.checks !== 'failure')
      show('Checks failed', `${p.title}\n${p.repo}#${p.number}`, p)
    if (p.checks === 'success' && was.checks === 'pending')
      show('Checks passed', `${p.title}\n${p.repo}#${p.number}`, p)
    if (p.review === 'approved' && was.review !== 'approved') show('Approved', `${p.title}\n${p.repo}#${p.number}`, p)
    if (p.review === 'changes' && was.review !== 'changes')
      show('Changes requested', `${p.title}\n${p.repo}#${p.number}`, p)
  }
}
