import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, FolderPlus, Loader2, RefreshCw, X } from 'lucide-react'
import type { CommitHit } from '../../shared/types.ts'
import { ago } from '../lib/time'
import type { Desk } from '../useDesk'
import { BranchName, Button, RepoStatus, SyncButtons } from '../ui'
import { GlobalSearch } from './Search'
import { UpdateBanner } from '../components/UpdateBanner'

export function Home({
  desk,
  onOpen,
  onPick,
}: {
  desk: Desk
  onOpen: (id: string) => void
  onPick: (hit: CommitHit) => void
}) {
  const repos = desk.repos ?? []
  const anyBusy = Object.values(desk.busy).some(Boolean)
  const toReview = repos.reduce((n, r) => n + r.toReview, 0)

  if (desk.repos && !desk.roots.length) return <FirstRun desk={desk} />

  return (
    <>
      <UpdateBanner onError={(m) => desk.toast(m, 'error')} />
      <h1 className="text-2xl font-semibold tracking-tight">Your repositories</h1>
      <p className="mt-1 text-ink2">
        {desk.repos ? `${repos.length} repositories` : 'Reading repositories…'}
        {toReview > 0 && (
          <>
            {' · '}
            <span className="text-ink">{toReview} changed files to review</span>
          </>
        )}
      </p>

      <GlobalSearch onPick={onPick} />

      <div className="mt-8 flex items-center justify-end gap-2">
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
                <BranchName name={r.branch} />
                {r.lastFetched && (
                  <span className="shrink-0 text-[12px] whitespace-nowrap" title="Last fetch">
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
              className="hidden shrink-0 group-hover:block focus-within:block"
              onClick={(e) => e.stopPropagation()}
            >
              <SyncButtons repo={r} busy={desk.busy[r.id]} compact onSync={(op) => void desk.sync(r.id, op)} />
            </span>
            <ChevronRight size={16} className="shrink-0 text-ink3" />
          </li>
        ))}
      </ul>

      <Folders desk={desk} />
    </>
  )
}

function AddFolder({ desk, autoFocus }: { desk: Desk; autoFocus?: boolean }) {
  const [path, setPath] = useState('')
  const submit = () => {
    if (!path.trim()) return
    void desk.addRoot(path.trim())
    setPath('')
  }
  return (
    <div className="flex gap-2">
      <input
        autoFocus={autoFocus}
        value={path}
        onChange={(e) => setPath(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="~/work"
        className="h-9 min-w-0 flex-1 rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
      />
      <Button kind="primary" onClick={submit} disabled={!path.trim()}>
        <FolderPlus size={14} /> Add folder
      </Button>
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
        <AddFolder desk={desk} autoFocus />
      </div>
    </div>
  )
}

function Folders({ desk }: { desk: Desk }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-10">
      <button onClick={() => setOpen(!open)} className="text-[13px] text-ink3 hover:text-ink2">
        {open ? 'Hide folders' : `Scanning ${desk.roots.length} folder${desk.roots.length === 1 ? '' : 's'} · Change`}
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <ul className="space-y-1">
            {desk.roots.map((r) => (
              <li key={r} className="flex items-center justify-between rounded-md bg-surface px-3 py-2">
                <span className="font-mono text-[13px]">{r}</span>
                <Button kind="ghost" className="h-7 px-2" title="Stop scanning" onClick={() => void desk.removeRoot(r)}>
                  <X size={14} />
                </Button>
              </li>
            ))}
          </ul>
          <AddFolder desk={desk} />
        </div>
      )}
    </div>
  )
}
