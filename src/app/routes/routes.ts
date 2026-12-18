// The page lives in the URL hash (#/repo/<id>, #/settings), so reload and Back work.
// Each page reads its route from the hash in one table, and writes it back in another.

export type Route =
  | { page: 'home' }
  | { page: 'repo'; id: string }
  | { page: 'settings' }
  | { page: 'pulls'; repo?: string }
  | { page: 'issues' }
  | { page: 'deployments'; repo?: string }
  | { page: 'ticket'; key: string }
  | { page: 'pull'; host: string; repo: string; number: number }

export type Page = Route['page']
export type RouteOf<P extends Page> = Extract<Route, { page: P }>

/** The `?repo=` filter of a list page, if any. */
const repoParam = (hash: string) => new URLSearchParams(hash.split('?')[1] ?? '').get('repo') ?? undefined

/** Tried in order: the first that matches is the page. Home matches anything left. */
const READ: ((hash: string) => Route | null)[] = [
  (h) => {
    const id = /^#\/repo\/(\w+)/.exec(h)?.[1]
    return id ? { page: 'repo', id } : null
  },
  (h) => (h === '#/settings' ? { page: 'settings' } : null),
  (h) => (h === '#/issues' ? { page: 'issues' } : null),
  (h) => (h.startsWith('#/deployments') ? { page: 'deployments', repo: repoParam(h) } : null),
  (h) => {
    const key = /^#\/ticket\/([A-Za-z]\w*-\d+)$/.exec(h)?.[1]
    return key ? { page: 'ticket', key: key.toUpperCase() } : null
  },
  (h) => {
    const m = /^#\/pull\/([\w.-]+)\/([\w.-]+\/[\w.-]+)\/(\d+)$/.exec(h)
    return m ? { page: 'pull', host: m[1], repo: m[2], number: Number(m[3]) } : null
  },
  (h) => (h.startsWith('#/pulls') ? { page: 'pulls', repo: repoParam(h) } : null),
]

export function parseHash(hash: string): Route {
  for (const read of READ) {
    const route = read(hash)
    if (route) return route
  }
  return { page: 'home' }
}

const WRITE: { [P in Page]: (r: RouteOf<P>) => string } = {
  home: () => '',
  repo: (r) => `/repo/${r.id}`,
  settings: () => '/settings',
  pulls: (r) => (r.repo ? `/pulls?repo=${encodeURIComponent(r.repo)}` : '/pulls'),
  issues: () => '/issues',
  deployments: (r) => (r.repo ? `/deployments?repo=${encodeURIComponent(r.repo)}` : '/deployments'),
  ticket: (r) => `/ticket/${r.key}`,
  pull: (r) => `/pull/${r.host}/${r.repo}/${r.number}`,
}

/** The hash for a route, without the leading #. */
export function hashOf(route: Route): string {
  // TypeScript can't tie route.page to the matching writer by itself
  return (WRITE[route.page] as (r: Route) => string)(route)
}
