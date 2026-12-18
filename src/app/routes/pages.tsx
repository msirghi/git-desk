import type { ReactNode } from 'react'
import type { RepoSummary } from '../../../shared/types/index.ts'
import { Home } from '../../features/home'
import { RepoPage } from '../../features/repo'
import { Deployments } from '../../features/deployments'
import { Issues } from '../../features/jira'
import { PullPage } from '../../features/pulls'
import { Pulls } from '../../features/pulls'
import { Settings } from '../../features/settings'
import { TicketPage } from '../../features/jira'
import type { Page, Route, RouteOf } from './routes'

/** What every page gets from the shell. */
export interface PageContext {
  go: (to: Route) => void
  back: { go: () => void; label: string }
  /** The repository a repo route names; the shell sends you home when it's gone. */
  repo?: RepoSummary
}

interface PageDef<P extends Page> {
  /** How wide the page may grow. */
  width: string
  render: (route: RouteOf<P>, ctx: PageContext) => ReactNode
}

/** Page → what it draws. One row a page: add a page here and in routes.ts. */
export const PAGES: { [P in Page]: PageDef<P> } = {
  home: {
    width: 'max-w-[96rem]',
    render: (_, { go }) => (
      <Home
        onOpen={(id) => go({ page: 'repo', id })}
        onSettings={() => go({ page: 'settings' })}
        onPulls={() => go({ page: 'pulls' })}
      />
    ),
  },
  repo: {
    width: 'max-w-[120rem]',
    render: (_, { repo, back }) =>
      repo && <RepoPage key={repo.id} repo={repo} onBack={back.go} backLabel={back.label} />,
  },
  pull: {
    width: 'max-w-[120rem]',
    render: (r, { back }) => (
      <PullPage key={`${r.host}/${r.repo}#${r.number}`} pr={r} onBack={back.go} backLabel={back.label} />
    ),
  },
  pulls: {
    width: 'max-w-4xl',
    render: (r, { back }) => <Pulls repoFilter={r.repo} onBack={back.go} backLabel={back.label} />,
  },
  issues: {
    width: 'max-w-4xl',
    render: (_, { back }) => <Issues onBack={back.go} backLabel={back.label} />,
  },
  deployments: {
    width: 'max-w-4xl',
    render: (r, { back }) => <Deployments repoFilter={r.repo} onBack={back.go} backLabel={back.label} />,
  },
  ticket: {
    width: 'max-w-4xl',
    render: (r, { back }) => <TicketPage key={r.key} ticketKey={r.key} onBack={back.go} backLabel={back.label} />,
  },
  settings: {
    width: 'max-w-4xl',
    render: (_, { back }) => <Settings onBack={back.go} backLabel={back.label} />,
  },
}

/** The page for a route, drawn. */
export function renderPage(route: Route, ctx: PageContext): ReactNode {
  // TypeScript can't tie route.page to the matching row by itself
  return (PAGES[route.page].render as (r: Route, c: PageContext) => ReactNode)(route, ctx)
}
