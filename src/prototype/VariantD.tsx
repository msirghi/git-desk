// PROTOTYPE — Variant D: C's light home (all repos + one search) and B's review,
// on a repo page that keeps the same calm single column instead of a drawer.
import { useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react'
import type { Commit, Repo } from './data'
import type { GitStore } from './useGitStore'
import {
  BranchDialog,
  BranchName,
  Button,
  DiffView,
  Empty,
  FileIcon,
  LineStats,
  RepoStatus,
  ReviewCheck,
  SyncButtons,
  cx,
} from './ui'
import { GlobalSearch } from './VariantC'
import { Timeline } from './VariantB'

export const nameD = 'C + B mix'

export function VariantD({ store }: { store: GitStore }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [target, setTarget] = useState<{ repo: Repo; commit: Commit } | null>(null)
  const open = store.repos.find((r) => r.id === openId)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-8 py-10">
        {open ? (
          <RepoPage key={open.id} repo={open} store={store} onBack={() => setOpenId(null)} />
        ) : (
          <Home store={store} onOpen={setOpenId} onPick={(hit) => setTarget(hit)} />
        )}
      </div>
      {target && (
        <BranchDialog
          repo={target.repo}
          commit={target.commit}
          onClose={() => setTarget(null)}
          onCreate={(name) => {
            store.createBranch(target.repo.id, name, target.commit.hash)
            setTarget(null)
          }}
        />
      )}
    </div>
  )
}

function Home({
  store,
  onOpen,
  onPick,
}: {
  store: GitStore
  onOpen: (id: string) => void
  onPick: (hit: { repo: Repo; commit: Commit }) => void
}) {
  const busy = store.repos.some((r) => r.busy)
  const toReview = store.repos.reduce((n, r) => n + r.changes.filter((f) => !f.reviewed).length, 0)

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Your repositories</h1>
      <p className="mt-1 text-ink2">
        {store.repos.length} repositories
        {toReview > 0 && (
          <>
            {' · '}
            <span className="text-ink">{toReview} changed files to review</span>
          </>
        )}
      </p>

      <GlobalSearch store={store} onPick={onPick} />

      <div className="mt-8 flex items-center justify-end gap-2">
        <Button kind="ghost" disabled={busy} onClick={() => store.syncAll('fetch')}>
          <RefreshCw size={14} /> Fetch all
        </Button>
        <Button kind="ghost" disabled={busy} onClick={() => store.syncAll('pull')}>
          <ArrowDown size={14} /> Pull all
        </Button>
        <Button kind="ghost" disabled={busy} onClick={() => store.syncAll('push')}>
          <ArrowUp size={14} /> Push all
        </Button>
      </div>

      <ul className="mt-2 divide-y divide-line border-y border-line">
        {store.repos.map((r) => {
          const pending = r.changes.filter((f) => !f.reviewed).length
          return (
            <li
              key={r.id}
              onClick={() => onOpen(r.id)}
              className="group -mx-3 flex cursor-pointer items-center gap-4 rounded-lg px-3 py-4 hover:bg-surface"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  <span className="font-medium">{r.name}</span>
                  <RepoStatus repo={r} />
                </div>
                <BranchName name={r.branch} className="mt-1 text-ink3" />
              </div>
              {pending > 0 && (
                <span className="rounded-full bg-acc-soft px-2.5 py-1 text-[12px] font-medium text-acc">
                  Review {pending}
                </span>
              )}
              <span className="opacity-0 transition-opacity group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                <SyncButtons repo={r} compact onSync={(op) => store.sync(r.id, op)} />
              </span>
              <ChevronRight size={16} className="text-ink3" />
            </li>
          )
        })}
      </ul>
    </>
  )
}

function RepoPage({ repo, store, onBack }: { repo: Repo; store: GitStore; onBack: () => void }) {
  const [tab, setTab] = useState<'review' | 'commits'>(repo.changes.length ? 'review' : 'commits')

  return (
    <>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> All repositories
      </button>

      <div className="mt-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{repo.name}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink2">
            <BranchName name={repo.branch} className="text-ink" />
            {repo.branch !== repo.base && (
              <>
                <span>into</span>
                <span className="font-mono text-[12px]">{repo.base}</span>
              </>
            )}
          </p>
        </div>
        <SyncButtons repo={repo} onSync={(op) => store.sync(repo.id, op)} />
      </div>

      <div className="mt-6 flex gap-6 border-b border-line">
        {(['review', 'commits'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cx(
              '-mb-px border-b-2 pb-2.5 text-[14px] font-medium',
              tab === t ? 'border-ink text-ink' : 'border-transparent text-ink3 hover:text-ink2',
            )}
          >
            {t === 'review' ? `Changes · ${repo.changes.length}` : 'Commits'}
          </button>
        ))}
      </div>

      <div className="mt-6">{tab === 'review' ? <Review repo={repo} store={store} /> : <Timeline repo={repo} store={store} />}</div>
    </>
  )
}

function Review({ repo, store }: { repo: Repo; store: GitStore }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  if (!repo.changes.length)
    return <Empty icon={<Check size={18} />} title="Nothing to review" text="No uncommitted changes in this repository." />

  const done = repo.changes.filter((f) => f.reviewed).length
  const all = done === repo.changes.length
  const isOpen = (path: string, reviewed: boolean) => open[path] ?? !reviewed

  return (
    <>
      <div className="flex items-center gap-4">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-add transition-all"
            style={{ width: `${(done / repo.changes.length) * 100}%` }}
          />
        </div>
        <span className={cx('text-[13px] tabular-nums', all ? 'text-add' : 'text-ink2')}>
          {all ? 'All files reviewed' : `${done} of ${repo.changes.length} reviewed`}
        </span>
      </div>

      <div className="mt-5 space-y-3">
        {repo.changes.map((f) => {
          const expanded = isOpen(f.path, f.reviewed)
          return (
            <section
              key={f.path}
              className={cx('overflow-hidden rounded-xl border bg-surface', f.reviewed ? 'border-line' : 'border-line2')}
            >
              <header
                className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3"
                onClick={() => setOpen((o) => ({ ...o, [f.path]: !expanded }))}
              >
                <span className={cx('flex min-w-0 items-center gap-2', f.reviewed && 'opacity-60')}>
                  {expanded ? (
                    <ChevronDown size={15} className="text-ink3" />
                  ) : (
                    <ChevronRight size={15} className="text-ink3" />
                  )}
                  <FileIcon status={f.status} />
                  <span className="truncate text-[13px] font-medium">{f.path.split('/').pop()}</span>
                  <span className="hidden truncate text-[12px] text-ink3 sm:inline">
                    {f.path.split('/').slice(0, -1).join('/')}
                  </span>
                  <LineStats file={f} />
                </span>
                <ReviewCheck
                  checked={f.reviewed}
                  onToggle={() => {
                    store.toggleReviewed(repo.id, f.path)
                    setOpen((o) => ({ ...o, [f.path]: f.reviewed }))
                  }}
                />
              </header>
              {expanded && (
                <div className="border-t border-line">
                  <DiffView file={f} />
                </div>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}
