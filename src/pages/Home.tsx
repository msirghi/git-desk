import { ArrowDown, ArrowUp, ChevronRight, Loader2, RefreshCw, Settings } from 'lucide-react'
import type { CommitHit } from '../../shared/types.ts'
import { ago } from '../lib/time'
import type { Desk } from '../useDesk'
import { BranchName, Button, RepoStatus, SyncButtons } from '../ui'
import { GlobalSearch } from './Search'
import { FolderPicker } from '../components/FolderPicker'
import { UpdateBanner } from '../components/UpdateBanner'

export function Home({
  desk,
  onOpen,
  onSettings,
  onPick,
}: {
  desk: Desk
  onOpen: (id: string) => void
  onSettings: () => void
  onPick: (hit: CommitHit) => void
}) {
  const repos = desk.repos ?? []
  const anyBusy = Object.values(desk.busy).some(Boolean)
  const toReview = repos.reduce((n, r) => n + r.toReview, 0)

  if (desk.repos && !desk.roots.length) return <FirstRun desk={desk} />

  return (
    <>
      <UpdateBanner onError={(m) => desk.toast(m, 'error')} />
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Your repositories</h1>
        <Button kind="ghost" className="px-2" title="Settings" onClick={onSettings}>
          <Settings size={17} />
        </Button>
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

      <GlobalSearch repos={repos} onOpenRepo={onOpen} onPick={onPick} />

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

      <ul className="mt-2 divide-y divide-line border-y border-line">
        {repos.map((r) => (
          <li
            key={r.id}
            onClick={() => onOpen(r.id)}
            className="group -mx-3 flex cursor-pointer items-center gap-4 rounded-lg px-3 py-4 hover:bg-surface"
          >
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-3">
                <span className="truncate font-medium">{r.name}</span>
                <RepoStatus repo={r} busy={desk.busy[r.id]} />
              </div>
              <div className="mt-1 flex min-w-0 items-center gap-3 text-ink3">
                <BranchName name={r.branch} className="min-w-[5rem]" />
                {r.lastFetched && (
                  <span className="hidden min-w-0 truncate text-[12px] whitespace-nowrap sm:inline" title="Last fetch">
                    fetched {ago(r.lastFetched)}
                  </span>
                )}
              </div>
            </div>
            {r.toReview > 0 && (
              <span className="shrink-0 rounded-full bg-acc-soft px-2.5 py-1 text-[12px] font-medium whitespace-nowrap text-acc">
                Review {r.toReview}
              </span>
            )}
            <span
              className="hidden shrink-0 md:group-hover:block md:focus-within:block"
              onClick={(e) => e.stopPropagation()}
            >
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
