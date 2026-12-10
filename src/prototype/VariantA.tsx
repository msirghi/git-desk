// PROTOTYPE — Variant A: classic three panes (repos · list · detail).
import { useState } from 'react'
import { Columns2, FileCheck2, GitBranch, History, Rows2, Search } from 'lucide-react'
import type { Commit, Repo } from './data'
import type { GitStore } from './useGitStore'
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

export const nameA = 'Three panes'

export function VariantA({ store }: { store: GitStore }) {
  const [repoId, setRepoId] = useState(store.repos[0].id)
  const [tab, setTab] = useState<'changes' | 'history'>('changes')
  const repo = store.repos.find((r) => r.id === repoId) ?? store.repos[0]

  return (
    <div className="flex h-full">
      <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-surface">
        <div className="flex h-12 items-center justify-between border-b border-line px-4">
          <span className="text-[13px] font-semibold">Repositories</span>
          <Button kind="ghost" className="h-7 px-2 text-[12px]" onClick={() => store.syncAll('fetch')}>
            Fetch all
          </Button>
        </div>
        <nav className="flex-1 overflow-y-auto p-2">
          {store.repos.map((r) => (
            <button
              key={r.id}
              onClick={() => setRepoId(r.id)}
              className={cx(
                'mb-0.5 flex w-full flex-col gap-1 rounded-lg px-3 py-2.5 text-left transition-colors',
                r.id === repo.id ? 'bg-acc-soft' : 'hover:bg-sunken',
              )}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className={cx('truncate font-medium', r.id === repo.id && 'text-acc')}>{r.name}</span>
                <RepoStatus repo={r} />
              </span>
              <BranchName name={r.branch} className="text-ink3" />
            </button>
          ))}
        </nav>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="font-semibold">{repo.name}</span>
            <BranchName name={repo.branch} className="rounded-md bg-sunken px-2 py-1 text-ink2" />
          </div>
          <SyncButtons repo={repo} onSync={(op) => store.sync(repo.id, op)} />
        </header>

        <div className="flex h-10 shrink-0 items-end gap-1 border-b border-line bg-surface px-3">
          <TabButton active={tab === 'changes'} onClick={() => setTab('changes')}>
            <FileCheck2 size={14} /> Changes <Count tone="muted">{repo.changes.length}</Count>
          </TabButton>
          <TabButton active={tab === 'history'} onClick={() => setTab('history')}>
            <History size={14} /> History
          </TabButton>
        </div>

        <div className="min-h-0 flex-1">
          {tab === 'changes' ? (
            <ChangesPane key={repo.id} repo={repo} store={store} />
          ) : (
            <HistoryPane key={repo.id} repo={repo} store={store} />
          )}
        </div>
      </main>
    </div>
  )
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        '-mb-px flex h-9 items-center gap-1.5 border-b-2 px-3 text-[13px] font-medium',
        active ? 'border-acc text-ink' : 'border-transparent text-ink2 hover:text-ink',
      )}
    >
      {children}
    </button>
  )
}

function ChangesPane({ repo, store }: { repo: Repo; store: GitStore }) {
  const [path, setPath] = useState(repo.changes[0]?.path)
  const [split, setSplit] = useState(false)
  const file = repo.changes.find((f) => f.path === path)
  const reviewed = repo.changes.filter((f) => f.reviewed).length

  if (!repo.changes.length)
    return <Empty icon={<FileCheck2 size={18} />} title="No changes" text="The working tree is clean." />

  return (
    <div className="flex h-full">
      <div className="flex w-80 shrink-0 flex-col border-r border-line bg-surface">
        <div className="flex items-center justify-between px-4 py-3 text-[12px] text-ink2">
          <span>
            {repo.changes.length} files changed
          </span>
          <span className="tabular-nums">
            {reviewed}/{repo.changes.length} viewed
          </span>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {repo.changes.map((f) => (
            <button
              key={f.path}
              onClick={() => setPath(f.path)}
              className={cx(
                'flex w-full items-center gap-2 rounded-md px-2 py-2 text-left',
                f.path === path ? 'bg-acc-soft' : 'hover:bg-sunken',
                f.reviewed && 'opacity-55',
              )}
            >
              <FileIcon status={f.status} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">{f.path.split('/').pop()}</span>
                <span className="block truncate text-[11px] text-ink3">
                  {f.path.split('/').slice(0, -1).join('/')}
                </span>
              </span>
              <LineStats file={f} />
            </button>
          ))}
        </div>
      </div>

      {file && (
        <div className="flex min-w-0 flex-1 flex-col bg-surface">
          <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-line px-4">
            <span className="flex min-w-0 items-center gap-2">
              <FileIcon status={file.status} />
              <span className="truncate font-mono text-[12px]">{file.path}</span>
              <LineStats file={file} />
            </span>
            <span className="flex items-center gap-2">
              <div className="flex rounded-md border border-line2 p-0.5">
                <IconToggle active={!split} onClick={() => setSplit(false)} title="Unified">
                  <Rows2 size={14} />
                </IconToggle>
                <IconToggle active={split} onClick={() => setSplit(true)} title="Side by side">
                  <Columns2 size={14} />
                </IconToggle>
              </div>
              <ReviewCheck checked={file.reviewed} onToggle={() => store.toggleReviewed(repo.id, file.path)} />
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <DiffView file={file} split={split} />
          </div>
        </div>
      )}
    </div>
  )
}

function IconToggle({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean
  onClick: () => void
  title: string
  children: React.ReactNode
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={cx('grid h-6 w-7 place-items-center rounded', active ? 'bg-sunken text-ink' : 'text-ink3')}
    >
      {children}
    </button>
  )
}

function HistoryPane({ repo, store }: { repo: Repo; store: GitStore }) {
  const [query, setQuery] = useState('')
  const [target, setTarget] = useState<Commit | null>(null)
  const q = query.trim().toLowerCase()
  const list = q
    ? repo.commits.filter((c) => c.hash.startsWith(q) || c.message.toLowerCase().includes(q))
    : repo.commits

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="border-b border-line p-3">
        <div className="relative max-w-lg">
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Paste a hash or search messages"
            className="h-9 w-full rounded-md border border-line2 bg-bg pr-3 pl-9 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {list.length === 0 && <Empty icon={<Search size={18} />} title="No commits found" text={`Nothing matches “${query}”.`} />}
        {list.map((c) => (
          <div
            key={c.hash}
            className="group flex items-center gap-4 border-b border-line px-4 py-2.5 hover:bg-sunken"
          >
            <span className="w-16 shrink-0 font-mono text-[12px] text-acc">{short(c.hash)}</span>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span className="truncate">{c.message}</span>
              <Refs refs={c.refs} />
            </span>
            <span className="w-24 shrink-0 truncate text-[12px] text-ink2">{c.author}</span>
            <span className="w-24 shrink-0 text-right text-[12px] text-ink3">{c.when}</span>
            <Button
              className="h-7 shrink-0 px-2.5 text-[12px] opacity-0 group-hover:opacity-100 focus:opacity-100"
              onClick={() => setTarget(c)}
            >
              <GitBranch size={13} /> Branch from here
            </Button>
          </div>
        ))}
      </div>
      {target && (
        <BranchDialog
          repo={repo}
          commit={target}
          onClose={() => setTarget(null)}
          onCreate={(name) => {
            store.createBranch(repo.id, name, target.hash)
            setTarget(null)
          }}
        />
      )}
    </div>
  )
}
