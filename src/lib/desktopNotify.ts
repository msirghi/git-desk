// Notices about new commits on the server, and about pull requests: someone asked for your review, checks
// failed or passed on yours, a reviewer approved, asked for changes or commented. In the app always,
// on the desktop with notifications on. Compared with what was seen last time, so each event notifies once.
import type { PullLists, PullRequest, RepoSummary } from '../../shared/types/index.ts'
import { asBool, asObject, readStored, removeStored, writeStored } from './storage'

const ON = 'git-desk:notify'
const SEEN = 'git-desk:notify-seen'

interface Seen {
  requested: string[]
  mine: Record<string, { checks: PullRequest['checks']; review: PullRequest['review']; talk?: number }>
}

/** A record of what was seen, when it has the shape this version writes. */
const asSeen = (v: unknown): Seen | undefined => {
  const o = asObject<Partial<Seen>>(v)
  return o && Array.isArray(o.requested) && asObject(o.mine) ? (o as Seen) : undefined
}

const keyOf = (p: PullRequest) => `${p.host}/${p.repo}#${p.number}`

export const notifySupported = () => typeof Notification !== 'undefined'
export const notifyOn = () =>
  notifySupported() && readStored(ON, false, { parse: asBool }) && Notification.permission === 'granted'

export async function setNotify(on: boolean): Promise<boolean> {
  if (!on) {
    removeStored(ON)
    return false
  }
  if (!notifySupported()) return false
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') return false
  writeStored(ON, true)
  return true
}

function desktop(title: string, body: string, p: PullRequest) {
  if (!notifyOn()) return
  const n = new Notification(title, { body, tag: keyOf(p) + title, icon: '/icon-192.png' })
  n.onclick = () => {
    window.focus()
    location.hash = `/pull/${p.host}/${p.repo}/${p.number}`
    n.close()
  }
}

/** Shown in the app (a toast) and, with notifications on, on the desktop. */
export function notifyPulls(lists: PullLists, toast: (text: string, tone?: 'error') => void = () => {}) {
  const now: Seen = {
    requested: lists.reviewRequested.map(keyOf),
    mine: Object.fromEntries(lists.mine.map((p) => [keyOf(p), { checks: p.checks, review: p.review, talk: p.talk }])),
  }
  const before = readStored<Seen | null>(SEEN, null, { parse: asSeen })
  writeStored(SEEN, now)
  // First look (or a record from an older version): remember the state, notify nothing.
  if (!before) return
  const say = (title: string, p: PullRequest, bad = false) => {
    toast(`${title}: ${p.title} (#${p.number})`, bad ? 'error' : undefined)
    desktop(title, `${p.title}\n${p.repo}#${p.number}`, p)
  }
  for (const p of lists.reviewRequested)
    if (!before.requested.includes(keyOf(p))) say(`Review requested by ${p.author}`, p)
  for (const p of lists.mine) {
    const was = before.mine[keyOf(p)]
    if (!was) continue
    if (p.checks === 'failure' && was.checks !== 'failure') say('Checks failed', p, true)
    if (p.checks === 'success' && was.checks === 'pending') say('Checks passed', p)
    if (p.review === 'approved' && was.review !== 'approved') say('Approved', p)
    if (p.review === 'changes' && was.review !== 'changes') say('Changes requested', p, true)
    if (was.talk !== undefined && p.talk > was.talk && p.lastBy && p.lastBy !== lists.login) {
      const more = p.talk - was.talk
      say(more === 1 ? `New comment from ${p.lastBy}` : `${more} new comments, the last from ${p.lastBy}`, p)
    }
  }
}

const REPOS = 'git-desk:notify-repos'
type SeenRepos = Record<string, { behind: number; base: number }>

/** New commits on the server since the last look: on your branch's upstream, or on the base
 * your branch will go into. Shown in the app, and on the desktop when notifications are on. */
export function notifyRepos(list: RepoSummary[], toast: (text: string) => void) {
  const seen = readStored<SeenRepos>(REPOS, {}, { parse: asObject })
  const next: typeof seen = {}
  for (const r of list) {
    if (r.error) continue
    const now = { behind: r.behind, base: r.baseBehind ?? 0 }
    next[r.id] = now
    const was = seen[r.id]
    if (!was) continue
    const lines: string[] = []
    if (now.behind > was.behind)
      lines.push(`${now.behind - was.behind} new on origin/${r.branch}: ${now.behind} to pull`)
    if (now.base > was.base)
      lines.push(`${now.base - was.base} new on origin/${r.base}: your branch is ${now.base} behind it`)
    if (!lines.length) continue
    toast(`${r.name}: ${lines.join('; ')}`)
    if (notifyOn()) {
      const n = new Notification(`New commits in ${r.name}`, {
        body: lines.join('\n'),
        tag: `repo:${r.id}`,
        icon: '/icon-192.png',
      })
      n.onclick = () => {
        window.focus()
        location.hash = `/repo/${r.id}`
        n.close()
      }
    }
  }
  writeStored(REPOS, next)
}

/** After your own fetch or pull: what it brought is not news. */
export function seenRepo(r: RepoSummary) {
  const seen = readStored<SeenRepos>(REPOS, {}, { parse: asObject })
  writeStored(REPOS, { ...seen, [r.id]: { behind: r.behind, base: r.baseBehind ?? 0 } })
}
