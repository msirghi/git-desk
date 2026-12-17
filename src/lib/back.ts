// "Back" goes where you came from: open a pull request from the start page and back takes
// you to the start page, from the pull request list and it takes you there. Every page
// remembers the address you reached it from, for this window's session.
import { tabOf } from './tabs'

const STORE = 'git-desk:came-from'

/** The page an address shows, so moving within it (another tab of a repository) is no move. */
function pageOf(hash: string): string {
  const path = hash.split('?')[0]
  if (path === '' || path === '#' || path === '#/') return '#/'
  return tabOf(hash) ?? path
}

let from: Record<string, string> = (() => {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(STORE) ?? '{}')
    return v && typeof v === 'object' ? (v as Record<string, string>) : {}
  } catch {
    return {}
  }
})()
let last = location.hash

window.addEventListener('hashchange', () => {
  const prev = last
  last = location.hash
  const here = pageOf(last)
  const was = pageOf(prev)
  if (here === was) return
  // going back to where the last page came from is a step back, not a new arrival
  if (from[was] && pageOf(from[was]) === here) return
  from = { ...from, [here]: prev }
  sessionStorage.setItem(STORE, JSON.stringify(from))
})

/** What a back link says for an address. */
function labelOf(hash: string, repos: { id: string; name: string }[] | null): string {
  const page = pageOf(hash)
  if (page === '#/') return 'Your work'
  if (page.startsWith('repo:')) return repos?.find((r) => r.id === page.slice(5))?.name ?? 'Repository'
  if (page.startsWith('pull:')) {
    const [, , name, n] = page.slice(5).split('/')
    return `${name} #${n}`
  }
  const ticket = /^#\/ticket\/(.+)$/.exec(page)?.[1]
  if (ticket) return ticket
  return (
    { '#/pulls': 'Pull requests', '#/issues': 'Issues', '#/deployments': 'Deployments', '#/settings': 'Settings' }[
      page
    ] ?? 'Back'
  )
}

export interface Back {
  label: string
  go: () => void
}

/** Back from the page now open: where you came from, else the fallback. */
export function backFrom(repos: { id: string; name: string }[] | null, fallback = '#/'): Back {
  const to = from[pageOf(location.hash)] ?? fallback
  return {
    label: labelOf(to, repos),
    go: () => {
      location.hash = to.replace(/^#/, '')
      window.scrollTo(0, 0)
    },
  }
}
