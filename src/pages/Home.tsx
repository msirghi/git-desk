import { ArrowDown, ArrowUp, ChevronRight, GitPullRequest, Loader2, RefreshCw, Settings } from 'lucide-react'
import type { CommitHit } from '../../shared/types.ts'
import { ago } from '../lib/time'
import type { Desk } from '../useDesk'
import { BranchName, Button, RepoStatus, SyncButtons } from '../ui'
import { GlobalSearch } from './Search'
import { commandsFor } from '../lib/commands'
import { useListNav } from '../lib/useListNav'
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
  const repos = desk.repos ?? []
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

  if (desk.repos && !desk.roots.length) return <FirstRun desk={desk} />

  return (
    <>
      <UpdateBanner onError={(m) => desk.toast(m, 'error')} />
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Your repositories</h1>
        <div className="flex items-center gap-1">
          <Button kind="ghost" onClick={onPulls} title="Pull requests that involve you">
            <GitPullRequest size={16} /> Pull requests
            {waiting > 0 && (
              <span className="rounded-full bg-acc px-1.5 text-[11px] font-semibold text-white tabular-nums">
                {waiting}
              </span>
            )}
          </Button>
          <Button kind="ghost" className="px-2" title="Settings" onClick={onSettings}>
            <Settings size={17} />
          </Button>
        </div>
      </div>
      <p className="mt-1 text-ink2">
        {desk.repos ? `${repos.length} repositories` : 'Reading repositories…'}
        {toReview > 0 && (
          <>
            {' · '}
            <span className="text-ink">{toReview} changed files to review</span>
          </>
        )}
      </p>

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

      <div className="mt-8 flex flex-wrap items-center justify-end gap-2">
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

      {!desk.repos && (
        <div className="flex items-center gap-2 py-6 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      )}

      <ul ref={list} aria-label="Repositories" className="mt-2 divide-y divide-line border-y border-line">
        {repos.map((r) => (
          <li key={r.id} className="group relative -mx-3 flex items-center gap-4 rounded-lg px-3 py-4 hover:bg-surface">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-3">
                {/* The whole row opens the repository; f / p / P fetch, pull, push it. */}
                <a
                  href={`#/repo/${r.id}`}
                  data-nav
                  onClick={(e) => {
                    e.preventDefault()
                    onOpen(r.id)
                  }}
                  onKeyDown={(e) => {
                    if (e.metaKey || e.ctrlKey || e.altKey) return
                    const op = e.key === 'f' ? 'fetch' : e.key === 'p' ? 'pull' : e.key === 'P' ? 'push' : null
                    if (!op) return
                    e.preventDefault()
                    void desk.sync(r.id, op)
                  }}
                  aria-keyshortcuts="f p Shift+P"
                  className="truncate rounded-lg font-medium outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-acc"
                >
                  {r.name}
                </a>
                <RepoStatus repo={r} busy={desk.busy[r.id]} />
              </div>
              <div className="mt-1 flex min-w-0 items-center gap-3 text-ink3">
                <BranchName name={r.branch} className="min-w-[5rem]" />
                {r.changed > 0 && (r.added > 0 || r.removed > 0) && (
                  <span className="shrink-0 font-mono text-[12px] tabular-nums" title="Uncommitted lines">
                    <span className="text-add">+{r.added}</span> <span className="text-del">−{r.removed}</span>
                  </span>
                )}
                {r.lastFetched && (
                  <span className="hidden min-w-0 truncate text-[12px] whitespace-nowrap sm:inline" title="Last fetch">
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
    </>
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
