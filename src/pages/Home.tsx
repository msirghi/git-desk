import {
  ArrowDown,
  ArrowUp,
  Brush,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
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
import { PullsSection } from '../components/home/PullsSection'
import { CopilotRuns } from '../components/home/CopilotRuns'
import { Morning } from '../components/home/Morning'
import { useMorning } from '../components/home/useMorning'
import { IssueChip } from '../components/jira/IssueChip'
import { jiraOn, useJiraSettings } from '../lib/jira'
import type { SyncOp } from '../../shared/types.ts'
import { ago } from '../lib/time'
import type { Desk } from '../useDesk'
import { BranchName, Button, Skeleton, SyncButtons } from '../ui'
import { useListNav } from '../lib/useListNav'
import { CleanupDialog } from '../components/Cleanup'
import { setRepoHidden, useHiddenRepos } from '../lib/hiddenRepos'
import { favoritesFirst, moveFavorite, toggleFavorite, useFavorites } from '../lib/favorites'
import { useReorder } from '../lib/useReorder'
import { cx } from '../lib/format'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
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
}: {
  desk: Desk
  onOpen: (id: string) => void
  onSettings: () => void
  onPulls: () => void
}) {
  const favs = useFavorites()
  const layout = useHomeLayout()
  const [arranging, setArranging] = useState(false)
  const hidden = useHiddenRepos()
  const [filter, setFilter] = useState<Filter>('all')
  const [openTrees, setOpenTrees] = useState<string[]>(() => readList(OPEN_TREES))
  const toggleTree = (id: string) => {
    const next = openTrees.includes(id) ? openTrees.filter((x) => x !== id) : [...openTrees, id]
    setOpenTrees(next)
    localStorage.setItem(OPEN_TREES, JSON.stringify(next))
  }
  const [showQuiet, setShowQuiet] = useState(() => localStorage.getItem(SHOW_QUIET) === 'true')
  const keepQuiet = (v: boolean) => {
    setShowQuiet(v)
    localStorage.setItem(SHOW_QUIET, String(v))
  }
  const deploys = useAllDeployments()
  const repos = favoritesFirst(desk.repos ?? [], favs)
  // favorites keep the order you drag them into (or ⌥↑ / ⌥↓ on one)
  const shownFavs = repos.filter((r) => favs.includes(r.id)).map((r) => r.id)
  const order = useReorder(shownFavs, moveFavorite)
  const movable = (id: string) => shownFavs.length > 1 && shownFavs.includes(id)
  const jira = jiraOn(useJiraSettings())
  const morning = useMorning(jira)
  const list = useListNav<HTMLUListElement>({ primary: true })
  const anyBusy = Object.values(desk.busy).some(Boolean)
  const waiting = desk.pulls?.reviewRequested.length ?? 0
  const prsOf = (id: string) =>
    new Set(
      [...(desk.pulls?.reviewRequested ?? []), ...(desk.pulls?.reviewed ?? []), ...(desk.pulls?.mine ?? [])]
        .filter((p) => p.localRepoId === id)
        .map((p) => p.number),
    ).size

  const visible = repos.filter((r) => !hidden.includes(r.id))
  const hiddenRepos = repos.filter((r) => hidden.includes(r.id))
  const forgotten = visible.filter(stale).length
  const toReview = visible.reduce((n, r) => n + r.toReview, 0)
  const failing = desk.pulls?.mine.filter((p) => p.checks === 'failure').length ?? 0
  const show = filter === 'hidden' && !hiddenRepos.length ? 'all' : filter
  const shown =
    show === 'hidden'
      ? hiddenRepos
      : visible.filter((r) =>
          show === 'changed'
            ? r.changed > 0
            : show === 'behind'
              ? r.behind > 0 || !!r.baseBehind
              : show === 'favorites'
                ? favs.includes(r.id)
                : true,
        )

  // eslint-disable-next-line react-hooks/purity -- ages only need to be right to the hour
  const now = Date.now()
  const compact = layout.compact
  // after a long absence the summary of what changed says it all; the one-line summary steps aside
  const away = !layout.hidden.includes('morning') && !!morning.since
  // worktrees fold under their repository, when it is in the list too (not in Changed, Behind, Hidden)
  const shownIds = new Set(shown.map((r) => r.id))
  const folding = show === 'all' || show === 'favorites'
  const treeParent = (r: RepoSummary) => (folding && r.worktreeOf && shownIds.has(r.worktreeOf) ? r.worktreeOf : null)
  const worktreesOf = (id: string) => shown.filter((r) => treeParent(r) === id)
  const tops = shown.filter((r) => !treeParent(r))
  // with nothing to do: no changes, nothing to pull or push, no pull request, not a favorite
  const busyWith = (r: RepoSummary) =>
    r.changed > 0 ||
    r.behind > 0 ||
    r.ahead > 0 ||
    !!r.error ||
    stale(r) ||
    prsOf(r.id) > 0 ||
    favs.includes(r.id) ||
    !!desk.busy[r.id]
  const quiet = (r: RepoSummary) => !busyWith(r) && !worktreesOf(r.id).some(busyWith)
  const lead = show === 'all' && !showQuiet ? tops.filter((r) => !quiet(r)) : tops
  const quietCount = show === 'all' ? tops.filter(quiet).length : 0

  if (desk.repos && !desk.roots.length) return <FirstRun desk={desk} />

  const summary: ReactNode[] = []
  if (waiting)
    summary.push(
      <a key="w" href="#/pulls" className="text-acc hover:underline">
        {waiting} {waiting === 1 ? 'review waits' : 'reviews wait'} for you
      </a>,
    )
  if (failing)
    summary.push(
      <a key="f" href="#/pulls" className="text-del hover:underline">
        {failing} of your pull requests {failing === 1 ? 'is' : 'are'} failing
      </a>,
    )
  if (toReview) summary.push(<span key="r" className="text-ink">{`${toReview} changed files to review`}</span>)
  if (forgotten)
    summary.push(
      <button key="s" onClick={() => setFilter('changed')} className="text-warn hover:underline">
        {forgotten} {forgotten === 1 ? 'repository holds' : 'repositories hold'} changes older than a day
      </button>,
    )

  const filterButton = (id: Filter, label: string, n?: number) => (
    <button
      key={id}
      onClick={() => setFilter(id)}
      aria-pressed={show === id}
      className={cx(
        'h-7 rounded-md px-2.5 text-[12px] font-medium',
        show === id ? 'bg-sunken text-ink' : 'text-ink2 hover:bg-sunken hover:text-ink',
      )}
    >
      {label}
      {n !== undefined && <span className="ml-1 font-normal text-ink3 tabular-nums">{n}</span>}
    </button>
  )

  const reposSection = (
    <section aria-label="Repositories" className="@container">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-[15px] font-semibold">
          Repositories <span className="font-normal text-ink3 tabular-nums">{visible.length}</span>
        </h2>
        <SyncAllMenu desk={desk} disabled={anyBusy || !repos.length} />
      </div>
      <div role="group" aria-label="Show" className="mt-2 flex flex-wrap items-center gap-0.5">
        {filterButton('all', 'All')}
        {filterButton('changed', 'Changed', visible.filter((r) => r.changed > 0).length)}
        {filterButton('behind', 'Behind', visible.filter((r) => r.behind > 0 || !!r.baseBehind).length)}
        {favs.length > 0 && filterButton('favorites', 'Favorites', visible.filter((r) => favs.includes(r.id)).length)}
        {hiddenRepos.length > 0 && filterButton('hidden', 'Hidden', hiddenRepos.length)}
        {show === 'hidden' && (
          <button
            onClick={() => {
              for (const r of hiddenRepos) setRepoHidden(r.id, false)
              setFilter('all')
            }}
            className="ml-auto h-7 rounded-md px-2.5 text-[12px] font-medium text-acc hover:bg-sunken"
          >
            Show them all again
          </button>
        )}
      </div>

      {!desk.repos && <Skeleton rows={6} label="Reading repositories" />}

      {desk.repos && (
        <div
          aria-hidden
          className="mt-2 hidden items-center gap-2.5 border-b border-line px-2 pb-1.5 text-[11px] font-semibold tracking-wide text-ink3 uppercase @min-[38rem]:flex"
        >
          <span className="w-5" />
          <span className="w-40">Name</span>
          <span className="flex-1">Branch</span>
          <span className="w-24">Lines</span>
          <span className="w-28">Sync</span>
          <span className="hidden w-24 @4xl:block">Fetched</span>
          <span className="w-24" />
        </div>
      )}

      <ul ref={list} aria-label="Repositories">
        {lead.map((r) => {
          const wt = worktreesOf(r.id)
          const open = openTrees.includes(r.id)
          return (
            <Fragment key={r.id}>
              {repoRow(r, wt, open)}
              {open && wt.map((w) => repoRow(w))}
            </Fragment>
          )
        })}
        {quietCount > 0 && (
          <li>
            <button
              onClick={() => keepQuiet(!showQuiet)}
              aria-expanded={showQuiet}
              className="flex w-full items-center gap-1.5 px-2 py-2 text-left text-[12px] text-ink3 hover:text-ink2"
            >
              {showQuiet ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              {showQuiet ? 'Leave out the ones with nothing to do' : `${quietCount} more with nothing to do`}
            </button>
          </li>
        )}
        {desk.repos && !shown.length && <li className="py-6 text-center text-[13px] text-ink3">No repository here.</li>}
      </ul>

      <button onClick={onSettings} className="mt-3 text-[12px] text-ink3 hover:text-ink2">
        Showing repositories from {desk.roots.map((r) => r.replace(/^\/(Users|home)\/[^/]+/, '~')).join(', ')} · Change
      </button>
    </section>
  )

  function repoRow(r: RepoSummary, wt: RepoSummary[] = [], open = false) {
    const isHidden = hidden.includes(r.id)
    const sub = !!treeParent(r)
    return (
      <li
        key={r.id}
        {...(movable(r.id) && !isHidden && !sub ? order.props(r.id) : {})}
        className={cx(
          'group relative flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line px-2 hover:bg-surface @min-[38rem]:flex-nowrap',
          compact ? 'min-h-9 py-1' : 'min-h-11 py-1.5',
          sub && 'pl-8',
          movable(r.id) && order.line(r.id),
          isHidden && 'opacity-70',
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
            'relative z-10 w-5 shrink-0 rounded p-0.5 hover:bg-sunken',
            favs.includes(r.id) ? 'text-warn' : 'text-ink3 opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
          )}
        >
          <Star size={14} fill={favs.includes(r.id) ? 'currentColor' : 'none'} />
        </button>
        <span className="flex min-w-0 flex-1 items-center gap-2 @min-[38rem]:w-40 @min-[38rem]:flex-none">
          {/* The whole row opens the repository; f / p / P fetch, pull, push it; s stars it; h hides it. */}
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
              if (e.key === 'h') {
                e.preventDefault()
                setRepoHidden(r.id, !isHidden)
                return
              }
              const op = e.key === 'f' ? 'fetch' : e.key === 'p' ? 'pull' : e.key === 'P' ? 'push' : null
              if (!op) return
              e.preventDefault()
              void desk.sync(r.id, op)
            }}
            aria-keyshortcuts="f p Shift+P s h"
            className={cx(
              'min-w-0 truncate rounded outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-acc',
              sub ? 'text-[13px] text-ink2' : 'font-medium',
            )}
          >
            {r.name}
          </a>
          {prsOf(r.id) > 0 && (
            <a
              href={`#/pulls?repo=${encodeURIComponent(r.remote ?? '')}`}
              title="Open pull requests that involve you"
              aria-label={`${prsOf(r.id)} open pull requests that involve you`}
              className="relative z-10 inline-flex shrink-0 items-center gap-0.5 rounded px-1 text-[11px] text-ink3 hover:bg-sunken hover:text-acc"
            >
              <GitPullRequest size={11} /> {prsOf(r.id)}
            </a>
          )}
          {wt.length > 0 && (
            <button
              onClick={() => toggleTree(r.id)}
              aria-expanded={open}
              title={open ? 'Fold the worktrees away' : `Show its ${wt.length} worktrees`}
              className="relative z-10 inline-flex shrink-0 items-center gap-0.5 rounded px-1 text-[11px] text-ink3 hover:bg-sunken hover:text-ink"
            >
              +{wt.length} {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            </button>
          )}
        </span>
        <span className="order-last flex w-full min-w-0 pl-8 @min-[38rem]:pl-0 items-center gap-2 text-ink3 @min-[38rem]:order-none @min-[38rem]:w-auto @min-[38rem]:flex-1">
          {r.branch !== r.base && <BranchName name={r.branch} className="min-w-0 shrink" />}
          <IssueChip text={r.branch} statusOnly />
          <span className="relative z-10 ml-auto hidden shrink-0 items-center gap-0.5 group-focus-within:flex group-hover:flex">
            <SyncButtons repo={r} busy={desk.busy[r.id]} compact onSync={(op) => void desk.sync(r.id, op)} />
            <button
              onClick={() => setRepoHidden(r.id, !isHidden)}
              title={
                isHidden ? 'Show it on the start page again (h)' : 'Hide it from the start page and the sidebar (h)'
              }
              aria-label={isHidden ? `Show ${r.name} again` : `Hide ${r.name}`}
              className="rounded p-1 text-ink3 hover:bg-sunken hover:text-ink"
            >
              {isHidden ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
          </span>
        </span>
        <span className="shrink-0 text-[12px] tabular-nums @min-[38rem]:w-24">
          {r.changed > 0 && (
            <span
              className="font-mono text-[11px] text-ink3"
              title={`${r.changed} uncommitted ${r.changed === 1 ? 'file' : 'files'}`}
              data-tip-info
            >
              {r.added > 0 || r.removed > 0 ? (
                <>
                  <span className="text-add/80">+{r.added}</span> <span className="text-del/80">−{r.removed}</span>
                </>
              ) : (
                `${r.changed} ${r.changed === 1 ? 'file' : 'files'}`
              )}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2 @min-[38rem]:w-28">
          <Sync r={r} busy={desk.busy[r.id]} />
          <DeployDot repo={deploys?.find((d) => d.repoId === r.id)} />
        </span>
        <span className="hidden w-24 shrink-0 truncate text-[12px] text-ink3 @4xl:block" title="Last fetch">
          {r.lastFetched && now - Date.parse(r.lastFetched) > DAY ? ago(r.lastFetched) : ''}
        </span>
        <span className="ml-auto flex shrink-0 items-center justify-end gap-2 @min-[38rem]:ml-0 @min-[38rem]:w-24">
          {isHidden ? (
            <button
              onClick={() => setRepoHidden(r.id, false)}
              className="relative z-10 rounded-md px-2 py-0.5 text-[12px] font-medium text-acc hover:bg-acc-soft"
            >
              Show again
            </button>
          ) : (
            r.toReview > 0 && (
              <span className="rounded-md bg-acc-soft px-2 py-0.5 text-[12px] font-medium whitespace-nowrap text-acc">
                Review {r.toReview}
              </span>
            )
          )}
          <ChevronRight size={15} className="text-ink3" />
        </span>
      </li>
    )
  }

  const sections: Record<SectionId, ReactNode> = {
    morning: null,
    copilot: <CopilotRuns desk={desk} />,
    todos: <Todos version={desk.version} />,
    pulls: <PullsSection desk={desk} compact={compact} />,
    tickets: jira ? <Tickets version={desk.version} /> : null,
    repos: reposSection,
  }

  return (
    <div>
      <UpdateBanner onError={(m) => desk.toast(m, 'error')} />
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Your work</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink3">
            {away
              ? null
              : !desk.repos
                ? 'Reading repositories…'
                : summary.length
                  ? summary.flatMap((n, i) => (i ? [<span key={`d${i}`}>·</span>, n] : [n]))
                  : 'Nothing waits on you.'}
            {desk.stale && (
              <span className="ml-2 inline-flex items-center gap-1 text-[12px]" title="Showing the last known state">
                <Loader2 size={12} className="animate-spin" /> updating
              </span>
            )}
          </p>
        </div>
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
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-ink2 hover:bg-sunken hover:text-ink md:hidden"
          >
            <CircleDot size={16} /> <span className="hidden sm:inline">Issues</span>
          </a>
          <a
            href="#/deployments"
            title="What is deployed where, in every repository"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-ink2 hover:bg-sunken hover:text-ink md:hidden"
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

      {away && !arranging && (
        <div className="mt-5">
          <Morning desk={desk} m={morning} />
        </div>
      )}

      {arranging ? (
        <Customize onDone={() => setArranging(false)} />
      ) : (
        <div className="mt-8 grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)]">
          {layout.columns.map((ids, col) => (
            <div
              key={col}
              // on a phone the column with the repositories comes first
              className={cx(
                'flex min-w-0 flex-col gap-9',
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

/** Fetch, pull or push every repository, or clean them up: one button, a short menu. */
function SyncAllMenu({ desk, disabled }: { desk: Desk; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const [cleaning, setCleaning] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const item =
    'flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-sunken disabled:opacity-50'
  const run = (op: SyncOp) => {
    setOpen(false)
    void desk.syncAll(op)
  }
  return (
    <div ref={box} className="relative">
      <Button kind="ghost" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
        <RefreshCw size={14} /> Sync all <ChevronDown size={13} className="text-ink3" />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 w-56 rounded-lg border border-line2 bg-surface p-1 shadow-lg"
        >
          <button role="menuitem" autoFocus disabled={disabled} className={item} onClick={() => run('fetch')}>
            <RefreshCw size={14} className="text-ink3" /> Fetch all
          </button>
          <button role="menuitem" disabled={disabled} className={item} onClick={() => run('pull')}>
            <ArrowDown size={14} className="text-ink3" /> Pull all
          </button>
          <button role="menuitem" disabled={disabled} className={item} onClick={() => run('push')}>
            <ArrowUp size={14} className="text-ink3" /> Push all
          </button>
          <div className="my-1 h-px bg-line" />
          <button
            role="menuitem"
            className={item}
            title="Delete merged branches and finished task folders in every repository"
            onClick={() => {
              setOpen(false)
              setCleaning(true)
            }}
          >
            <Brush size={14} className="text-ink3" /> Clean up…
          </button>
        </div>
      )}
      {cleaning && <CleanupDialog desk={desk} onClose={() => setCleaning(false)} />}
    </div>
  )
}

type Filter = 'all' | 'changed' | 'behind' | 'favorites' | 'hidden'

const OPEN_TREES = 'git-desk:home-open-worktrees'
const SHOW_QUIET = 'git-desk:home-show-quiet'
function readList(key: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Where a repository stands against its remote and base, or how long its changes have waited. */
function Sync({ r, busy }: { r: RepoSummary; busy?: SyncOp }) {
  if (busy)
    return (
      <span className="inline-flex items-center gap-1 text-[12px] text-ink3">
        <Loader2 size={12} className="animate-spin" />
        {busy === 'fetch' ? 'Fetching' : busy === 'pull' ? 'Pulling' : 'Pushing'}…
      </span>
    )
  if (r.error)
    return (
      <span className="text-[12px] text-del" title={r.error} data-tip-info>
        Can't read
      </span>
    )
  const parts: ReactNode[] = []
  if (r.behind > 0)
    parts.push(
      <span
        key="b"
        className="text-ink2"
        title={`${r.behind} ${r.behind === 1 ? 'commit' : 'commits'} on the remote to pull`}
        data-tip-info
      >
        ↓{r.behind}
      </span>,
    )
  if (r.ahead > 0)
    parts.push(
      <span
        key="a"
        className="text-ink2"
        title={`${r.ahead} local ${r.ahead === 1 ? 'commit' : 'commits'} to push`}
        data-tip-info
      >
        ↑{r.ahead}
      </span>,
    )
  if (r.baseBehind)
    parts.push(
      <span
        key="base"
        className="truncate text-ink3"
        title={`origin/${r.base} has ${r.baseBehind} ${r.baseBehind === 1 ? 'commit' : 'commits'} this branch doesn't have yet: merge or rebase ${r.base} to catch up`}
        data-tip-info
      >
        {`${r.baseBehind} behind ${r.base}`}
      </span>,
    )
  else if (stale(r))
    parts.push(
      <span
        key="s"
        className="truncate text-warn"
        title="Uncommitted changes lying here for a while: commit, stash or discard them"
        data-tip-info
      >
        {`left ${ago(r.changedSince)}`}
      </span>,
    )
  return <span className="flex min-w-0 items-center gap-1.5 text-[12px] whitespace-nowrap tabular-nums">{parts}</span>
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
