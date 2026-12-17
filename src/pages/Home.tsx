import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CircleDot,
  LayoutGrid,
  GitPullRequest,
  Loader2,
  RefreshCw,
  Rocket,
  Settings,
  Star,
} from 'lucide-react'
import { Tickets } from '../components/jira/Tickets'
import { DeployDot } from './Deployments'
import { useAllDeployments } from '../lib/deployments'
import { Todos } from '../components/todos/Todos'
import { MyPulls } from '../components/home/MyPulls'
import { CopilotRuns } from '../components/home/CopilotRuns'
import { WaitingReviews } from '../components/home/WaitingReviews'
import { Morning } from '../components/home/Morning'
import { IssueChip } from '../components/jira/IssueChip'
import { jiraOn, useJiraSettings } from '../lib/jira'
import type { CommitHit } from '../../shared/types.ts'
import { ago } from '../lib/time'
import type { Desk } from '../useDesk'
import { BranchName, Button, RepoStatus, Skeleton, SyncButtons } from '../ui'
import { GlobalSearch } from './Search'
import { commandsFor } from '../lib/commands'
import { useListNav } from '../lib/useListNav'
import { CleanupButton } from '../components/Cleanup'
import { favoritesFirst, moveFavorite, toggleFavorite, useFavorites } from '../lib/favorites'
import { useReorder } from '../lib/useReorder'
import { cx } from '../lib/format'
import { Fragment, useState, type ReactNode } from 'react'
import { Customize } from '../components/home/Customize'
import { useHomeLayout, type SectionId } from '../lib/homeLayout'
import type { RepoSummary } from '../../shared/types.ts'

const DAY = 24 * 3600_000
/** Uncommitted changes nobody touched for a day: easy to forget. */
const stale = (r: RepoSummary) => !!r.changedSince && Date.now() - Date.parse(r.changedSince) > DAY
import { FolderPicker } from '../components/FolderPicker'
import { UpdateBanner } from '../components/UpdateBanner'

export function Home({
  desk,
  onOpen,
  onSettings,
  onPulls,
  onPick,
}: {
  desk: Desk
  onOpen: (id: string) => void
  onSettings: () => void
  onPulls: () => void
  onPick: (hit: CommitHit) => void
}) {
  const favs = useFavorites()
  const layout = useHomeLayout()
  const [arranging, setArranging] = useState(false)
  const deploys = useAllDeployments()
  const repos = favoritesFirst(desk.repos ?? [], favs)
  // favorites keep the order you drag them into (or ⌥↑ / ⌥↓ on one)
  const shownFavs = repos.filter((r) => favs.includes(r.id)).map((r) => r.id)
  const order = useReorder(shownFavs, moveFavorite)
  const movable = (id: string) => shownFavs.length > 1 && shownFavs.includes(id)
  const jira = jiraOn(useJiraSettings())
  const list = useListNav<HTMLUListElement>({ primary: true })
  const anyBusy = Object.values(desk.busy).some(Boolean)
  const toReview = repos.reduce((n, r) => n + r.toReview, 0)
  const waiting = desk.pulls?.reviewRequested.length ?? 0
  const prsOf = (id: string) =>
    new Set(
      [...(desk.pulls?.reviewRequested ?? []), ...(desk.pulls?.reviewed ?? []), ...(desk.pulls?.mine ?? [])]
        .filter((p) => p.localRepoId === id)
        .map((p) => p.number),
    ).size

  const forgotten = repos.filter(stale).length

  if (desk.repos && !desk.roots.length) return <FirstRun desk={desk} />

  const counts = (
    <p className="mt-1 text-ink2">
      {desk.repos ? `${repos.length} repositories` : 'Reading repositories…'}
      {desk.stale && (
        <span
          className="ml-2 inline-flex items-center gap-1 text-[12px] text-ink3"
          title="Showing the last known state"
        >
          <Loader2 size={12} className="animate-spin" /> updating
        </span>
      )}
      {forgotten > 0 && (
        <>
          {' · '}
          <span className="text-warn">{forgotten} with changes older than a day</span>
        </>
      )}
      {toReview > 0 && (
        <>
          {' · '}
          <span className="text-ink">{toReview} changed files to review</span>
        </>
      )}
    </p>
  )

  const reposSection = (
    <div>
      <h2 className="text-[17px] font-semibold">Repositories</h2>
      {counts}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {repos.length > 0 && <CleanupButton desk={desk} />}
        <Button kind="ghost" disabled={anyBusy || !repos.length} onClick={() => void desk.syncAll('fetch')}>
          <RefreshCw size={14} /> Fetch all
        </Button>
        <Button kind="ghost" disabled={anyBusy || !repos.length} onClick={() => void desk.syncAll('pull')}>
          <ArrowDown size={14} /> Pull all
        </Button>
        <Button kind="ghost" disabled={anyBusy || !repos.length} onClick={() => void desk.syncAll('push')}>
          <ArrowUp size={14} /> Push all
        </Button>
      </div>

      {!desk.repos && <Skeleton rows={6} label="Reading repositories" />}

      <ul ref={list} aria-label="Repositories" className="mt-2 divide-y divide-line border-y border-line">
        {repos.map((r) => (
          <li
            key={r.id}
            {...(movable(r.id) ? order.props(r.id) : {})}
            className={cx(
              'group relative -mx-3 flex items-center gap-4 rounded-lg px-3 py-4 hover:bg-surface',
              movable(r.id) && order.line(r.id),
            )}
          >
            <button
              onClick={() => toggleFavorite(r.id)}
              aria-pressed={favs.includes(r.id)}
              title={
                favs.includes(r.id)
                  ? 'Remove from favorites (s). Drag the row, or ⌥↑ ⌥↓, to reorder favorites'
                  : 'Add to favorites: it stays at the top (s)'
              }
              className={cx(
                'relative z-10 -mr-2 shrink-0 rounded p-1 hover:bg-sunken',
                favs.includes(r.id)
                  ? 'text-warn'
                  : 'text-ink3 opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
              )}
            >
              <Star size={14} fill={favs.includes(r.id) ? 'currentColor' : 'none'} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                {/* The whole row opens the repository; f / p / P fetch, pull, push it; s stars it. */}
                <a
                  href={`#/repo/${r.id}`}
                  data-nav
                  onClick={(e) => {
                    e.preventDefault()
                    onOpen(r.id)
                  }}
                  onKeyDown={(e) => {
                    const row = e.currentTarget
                    if (movable(r.id) && order.onKey(r.id, e)) {
                      // the row moved: keep the focus on it
                      requestAnimationFrame(() => row.focus())
                      return
                    }
                    if (e.metaKey || e.ctrlKey || e.altKey) return
                    if (e.key === 's') {
                      e.preventDefault()
                      toggleFavorite(r.id)
                      return
                    }
                    const op = e.key === 'f' ? 'fetch' : e.key === 'p' ? 'pull' : e.key === 'P' ? 'push' : null
                    if (!op) return
                    e.preventDefault()
                    void desk.sync(r.id, op)
                  }}
                  aria-keyshortcuts="f p Shift+P s"
                  className="truncate rounded-lg font-medium outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-acc"
                >
                  {r.name}
                </a>
                <RepoStatus repo={r} busy={desk.busy[r.id]} />
                <DeployDot repo={deploys?.find((d) => d.repoId === r.id)} />
              </div>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-ink3">
                <BranchName name={r.branch} className="min-w-[7rem] shrink" />
                <IssueChip text={r.branch} statusOnly />
                {r.changed > 0 && (r.added > 0 || r.removed > 0) && (
                  <span className="shrink-0 font-mono text-[12px] tabular-nums" title="Uncommitted lines">
                    <span className="text-add">+{r.added}</span> <span className="text-del">−{r.removed}</span>
                  </span>
                )}
                {stale(r) && (
                  <span
                    className="shrink-0 rounded bg-warn-soft px-1.5 text-[11px] whitespace-nowrap text-warn"
                    title="Uncommitted changes lying here for a while: commit, stash or discard them"
                  >
                    changed {ago(r.changedSince)}
                  </span>
                )}
                {r.lastFetched && (
                  <span
                    className="hidden min-w-0 shrink-[4] truncate text-[12px] whitespace-nowrap sm:inline"
                    title="Last fetch"
                  >
                    fetched {ago(r.lastFetched)}
                  </span>
                )}
              </div>
            </div>
            {prsOf(r.id) > 0 && (
              <a
                href={`#/pulls?repo=${encodeURIComponent(r.remote ?? '')}`}
                title="Open pull requests that involve you"
                aria-label={`${prsOf(r.id)} open pull requests that involve you`}
                className="relative z-10 hidden shrink-0 items-center gap-1 rounded-full border border-line2 px-2 py-0.5 text-[12px] text-ink2 hover:text-acc sm:inline-flex"
              >
                <GitPullRequest size={12} /> {prsOf(r.id)}
              </a>
            )}
            {r.toReview > 0 && (
              <span className="shrink-0 rounded-full bg-acc-soft px-2.5 py-1 text-[12px] font-medium whitespace-nowrap text-acc">
                Review {r.toReview}
              </span>
            )}
            <span className="relative z-10 hidden shrink-0 md:group-focus-within:block md:group-hover:block">
              <SyncButtons repo={r} busy={desk.busy[r.id]} compact onSync={(op) => void desk.sync(r.id, op)} />
            </span>
            <ChevronRight size={16} className="shrink-0 text-ink3" />
          </li>
        ))}
      </ul>

      <button onClick={onSettings} className="mt-8 text-[13px] text-ink3 hover:text-ink2">
        Showing repositories from {desk.roots.map((r) => r.replace(/^\/(Users|home)\/[^/]+/, '~')).join(', ')} · Change
      </button>
    </div>
  )

  const sections: Record<SectionId, ReactNode> = {
    morning: <Morning desk={desk} jira={jira} />,
    copilot: <CopilotRuns desk={desk} />,
    todos: <Todos version={desk.version} />,
    waiting: <WaitingReviews desk={desk} />,
    mine: <MyPulls desk={desk} />,
    tickets: jira ? <Tickets version={desk.version} /> : null,
    repos: reposSection,
  }

  return (
    <div>
      <UpdateBanner onError={(m) => desk.toast(m, 'error')} />
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Your work</h1>
        <div className="flex items-center gap-1">
          {/* the sidebar has these on wider screens */}
          <Button kind="ghost" className="md:hidden" onClick={onPulls} title="Pull requests that involve you">
            <GitPullRequest size={16} /> Pull requests
            {waiting > 0 && (
              <span className="rounded-full bg-acc px-1.5 text-[11px] font-semibold text-white tabular-nums">
                {waiting}
              </span>
            )}
          </Button>
          <a
            href="#/issues"
            title="Issues assigned to you"
            className="inline-flex h-8 md:hidden items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-ink2 hover:bg-sunken hover:text-ink"
          >
            <CircleDot size={16} /> <span className="hidden sm:inline">Issues</span>
          </a>
          <a
            href="#/deployments"
            title="What is deployed where, in every repository"
            className="inline-flex h-8 md:hidden items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-ink2 hover:bg-sunken hover:text-ink"
          >
            <Rocket size={16} /> <span className="hidden sm:inline">Deployments</span>
          </a>
          <Button
            kind="ghost"
            className="px-2"
            title="Arrange the start page: hide sections, move them"
            aria-pressed={arranging}
            onClick={() => setArranging(!arranging)}
          >
            <LayoutGrid size={17} />
          </Button>
          <Button kind="ghost" className="px-2 md:hidden" title="Settings" onClick={onSettings}>
            <Settings size={17} />
          </Button>
        </div>
      </div>

      <GlobalSearch
        repos={repos}
        pulls={desk.pulls}
        onOpenRepo={onOpen}
        onPick={onPick}
        commands={[
          ...repos.flatMap((r) => commandsFor(desk, r).filter((c) => ['fetch', 'pull', 'push'].includes(c.id))),
          ...commandsFor(desk, null),
        ].map((c, i) => ({ ...c, id: `${i}:${c.id}` }))}
      />

      {arranging ? (
        <Customize onDone={() => setArranging(false)} />
      ) : (
        <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-2">
          {layout.columns.map((ids, col) => (
            <div
              key={col}
              // on a phone the column with the repositories comes first
              className={cx(
                'flex min-w-0 flex-col gap-10',
                ids.includes('repos') ? 'order-1' : 'order-2',
                col === 0 ? 'lg:order-1' : 'lg:order-2',
              )}
            >
              {ids
                .filter((id) => !layout.hidden.includes(id))
                .map((id) => (
                  <Fragment key={id}>{sections[id]}</Fragment>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function FirstRun({ desk }: { desk: Desk }) {
  return (
    <div className="mx-auto mt-16 max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight">Where are your repositories?</h1>
      <p className="mt-2 text-ink2">
        Add the folder that holds them. Git Desk finds every repository in it, up to two levels deep.
      </p>
      <div className="mt-6">
        <FolderPicker desk={desk} big />
      </div>
    </div>
  )
}
