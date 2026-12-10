// PROTOTYPE — Variant C: command centre. All repos in one table with bulk actions,
// one search across every repo's history (⌘K), and a drawer for a single repo.
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Command, GitBranch, RefreshCw, Search, X } from 'lucide-react'
import type { Commit, Repo } from './data'
import type { CommitHit, GitStore } from './useGitStore'
import {
  BranchDialog,
  BranchName,
  Button,
  Count,
  DiffView,
  Empty,
  FileIcon,
  LineStats,
  Refs,
  RepoStatus,
  ReviewCheck,
  SyncButtons,
  cx,
  short,
} from './ui'

export const nameC = 'Command centre'

export function VariantC({ store }: { store: GitStore }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [target, setTarget] = useState<{ repo: Repo; commit: Commit } | null>(null)
  const open = store.repos.find((r) => r.id === openId)
  const busy = store.repos.some((r) => r.busy)
  const behind = store.repos.reduce((n, r) => n + r.behind, 0)
  const ahead = store.repos.reduce((n, r) => n + r.ahead, 0)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-8 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Your repositories</h1>
        <p className="mt-1 text-ink2">
          {store.repos.length} repositories ·{' '}
          {behind > 0 ? <span className="text-warn">{behind} commits to pull</span> : 'nothing to pull'} ·{' '}
          {ahead > 0 ? <span className="text-acc">{ahead} to push</span> : 'nothing to push'}
        </p>

        <GlobalSearch store={store} onPick={(hit) => setTarget(hit)} />

        <div className="mt-8 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-ink2">All repositories</h2>
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => store.syncAll('fetch')}>
              <RefreshCw size={14} /> Fetch all
            </Button>
            <Button disabled={busy} onClick={() => store.syncAll('pull')}>
              <ArrowDown size={14} /> Pull all
            </Button>
            <Button disabled={busy} onClick={() => store.syncAll('push')}>
              <ArrowUp size={14} /> Push all
            </Button>
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-surface">
          <div className="grid grid-cols-[1.3fr_1.4fr_1fr_0.8fr_200px] gap-4 border-b border-line px-5 py-2.5 text-[12px] font-medium text-ink3">
            <span>Repository</span>
            <span>Branch</span>
            <span>Status</span>
            <span>Fetched</span>
            <span />
          </div>
          {store.repos.map((r) => (
            <div
              key={r.id}
              onClick={() => setOpenId(r.id)}
              className="grid cursor-pointer grid-cols-[1.3fr_1.4fr_1fr_0.8fr_200px] items-center gap-4 border-b border-line px-5 py-3 last:border-b-0 hover:bg-sunken"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="block truncate text-[12px] text-ink3">{r.path}</span>
              </span>
              <BranchName name={r.branch} className="text-ink2" />
              <RepoStatus repo={r} />
              <span className="text-[12px] text-ink3">{r.lastFetched}</span>
              <span className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                <SyncButtons repo={r} compact onSync={(op) => store.sync(r.id, op)} />
              </span>
            </div>
          ))}
        </div>
      </div>

      {open && <Drawer repo={open} store={store} onClose={() => setOpenId(null)} onBranch={(c) => setTarget({ repo: open, commit: c })} />}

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

export function GlobalSearch({ store, onPick }: { store: GitStore; onPick: (hit: CommitHit) => void }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const hits = store.findCommits(query).slice(0, 8)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="relative mt-6">
      <Search size={18} className="absolute top-[26px] left-4 -translate-y-1/2 text-ink3" />
      <input
        ref={input}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, hits.length - 1))
          if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
          if (e.key === 'Enter' && hits[active]) {
            onPick(hits[active])
            setQuery('')
          }
          if (e.key === 'Escape') setQuery('')
        }}
        placeholder="Find a commit in any repository — paste a hash or type a message"
        className="h-[52px] w-full rounded-xl border border-line2 bg-surface pr-20 pl-12 text-[15px] outline-none focus:border-acc focus:ring-4 focus:ring-acc/15"
      />
      <span className="absolute top-[26px] right-4 flex -translate-y-1/2 items-center gap-0.5 rounded-md border border-line2 px-1.5 py-0.5 text-[11px] text-ink3">
        <Command size={11} />K
      </span>

      {query.trim() && (
        <div className="absolute inset-x-0 top-[58px] z-20 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
          {hits.length === 0 && <div className="px-4 py-4 text-[13px] text-ink2">No commit matches “{query}”.</div>}
          {hits.map((h, i) => (
            <button
              key={h.repo.id + h.commit.hash}
              onMouseEnter={() => setActive(i)}
              onClick={() => {
                onPick(h)
                setQuery('')
              }}
              className={cx('flex w-full items-center gap-3 px-4 py-2.5 text-left', i === active && 'bg-acc-soft')}
            >
              <span className="w-16 shrink-0 font-mono text-[12px] text-acc">{short(h.commit.hash)}</span>
              <span className="min-w-0 flex-1 truncate">{h.commit.message}</span>
              <span className="shrink-0 rounded bg-sunken px-1.5 py-px text-[12px] text-ink2">{h.repo.name}</span>
              <span
                className={cx(
                  'flex shrink-0 items-center gap-1 text-[12px] text-acc',
                  i === active ? 'visible' : 'invisible',
                )}
              >
                <GitBranch size={13} /> Branch ↵
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Drawer({
  repo,
  store,
  onClose,
  onBranch,
}: {
  repo: Repo
  store: GitStore
  onClose: () => void
  onBranch: (c: Commit) => void
}) {
  const [tab, setTab] = useState<'changes' | 'history'>(repo.changes.length ? 'changes' : 'history')

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/20" onMouseDown={onClose}>
      <div
        className="flex h-full w-[min(860px,92vw)] flex-col border-l border-line bg-bg shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line bg-surface px-6 py-4">
          <div>
            <div className="text-lg font-semibold">{repo.name}</div>
            <BranchName name={repo.branch} className="mt-1 text-ink2" />
          </div>
          <div className="flex items-center gap-2">
            <SyncButtons repo={repo} onSync={(op) => store.sync(repo.id, op)} />
            <Button kind="ghost" className="px-2" onClick={onClose}>
              <X size={16} />
            </Button>
          </div>
        </div>
        <div className="flex gap-6 border-b border-line bg-surface px-6">
          {(['changes', 'history'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cx(
                '-mb-px flex items-center gap-1.5 border-b-2 py-2.5 text-[13px] font-medium',
                tab === t ? 'border-acc' : 'border-transparent text-ink2',
              )}
            >
              {t === 'changes' ? 'Changes' : 'History'}
              {t === 'changes' && <Count tone="muted">{repo.changes.length}</Count>}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {tab === 'changes' ? (
            repo.changes.length ? (
              <div className="space-y-4">
                {repo.changes.map((f) => (
                  <section key={f.path} className="overflow-hidden rounded-xl border border-line bg-surface">
                    <header className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <FileIcon status={f.status} />
                        <span className="truncate font-mono text-[12px]">{f.path}</span>
                        <LineStats file={f} />
                      </span>
                      <ReviewCheck checked={f.reviewed} onToggle={() => store.toggleReviewed(repo.id, f.path)} />
                    </header>
                    {!f.reviewed && (
                      <div className="border-t border-line">
                        <DiffView file={f} />
                      </div>
                    )}
                  </section>
                ))}
              </div>
            ) : (
              <Empty icon={<GitBranch size={18} />} title="No changes" text="The working tree is clean." />
            )
          ) : (
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              {repo.commits.map((c) => (
                <div key={c.hash} className="group flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                  <span className="w-16 shrink-0 font-mono text-[12px] text-acc">{short(c.hash)}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="truncate">{c.message}</span>
                    <Refs refs={c.refs} />
                  </span>
                  <span className="shrink-0 text-[12px] text-ink3">{c.when}</span>
                  <Button className="h-7 px-2.5 text-[12px] opacity-0 group-hover:opacity-100" onClick={() => onBranch(c)}>
                    <GitBranch size={13} /> Branch
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
