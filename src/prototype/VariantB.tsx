// PROTOTYPE — Variant B: review-first. Repos as tabs on top, agent changes as one long
// PR-style page with a progress bar; history as a timeline with an inline branch form.
import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, GitBranch, GitCommitHorizontal, Search } from 'lucide-react'
import type { Commit, Repo } from './data'
import type { GitStore } from './useGitStore'
import {
  BranchName,
  Button,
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

export const nameB = 'Review first'

export function VariantB({ store }: { store: GitStore }) {
  const [repoId, setRepoId] = useState(store.repos[0].id)
  const [mode, setMode] = useState<'review' | 'commits'>('review')
  const repo = store.repos.find((r) => r.id === repoId) ?? store.repos[0]

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-surface px-3 pt-2">
        {store.repos.map((r) => (
          <button
            key={r.id}
            onClick={() => setRepoId(r.id)}
            className={cx(
              '-mb-px flex items-center gap-2.5 rounded-t-lg border border-b-0 px-4 py-2 whitespace-nowrap',
              r.id === repo.id ? 'border-line bg-bg font-medium' : 'border-transparent text-ink2 hover:text-ink',
            )}
          >
            {r.name}
            <RepoStatus repo={r} />
          </button>
        ))}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-4">
          <div className="flex rounded-lg bg-sunken p-1">
            {(['review', 'commits'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={cx(
                  'rounded-md px-4 py-1.5 text-[13px] font-medium',
                  mode === m ? 'bg-surface text-ink shadow-sm' : 'text-ink2',
                )}
              >
                {m === 'review' ? `Review changes · ${repo.changes.length}` : 'Commits'}
              </button>
            ))}
          </div>
          <span className="text-[13px] text-ink2">
            on <BranchName name={repo.branch} className="text-ink" />
            {repo.branch !== repo.base && (
              <>
                {' '}
                → <span className="font-mono text-[12px]">{repo.base}</span>
              </>
            )}
          </span>
        </div>
        <SyncButtons repo={repo} onSync={(op) => store.sync(repo.id, op)} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-10">
        {mode === 'review' ? <Review key={repo.id} repo={repo} store={store} /> : <Timeline key={repo.id} repo={repo} store={store} />}
      </div>
    </div>
  )
}

function Review({ repo, store }: { repo: Repo; store: GitStore }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  if (!repo.changes.length)
    return <Empty icon={<Check size={18} />} title="Nothing to review" text="No uncommitted changes in this repository." />

  const done = repo.changes.filter((f) => f.reviewed).length
  const pct = Math.round((done / repo.changes.length) * 100)
  const isOpen = (path: string, reviewed: boolean) => open[path] ?? !reviewed

  return (
    <div className="flex gap-6">
      <aside className="sticky top-0 w-64 shrink-0 self-start">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-medium">Reviewed</span>
            <span className="text-[13px] tabular-nums text-ink2">
              {done} of {repo.changes.length}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken">
            <div className="h-full rounded-full bg-add transition-all" style={{ width: `${pct}%` }} />
          </div>
          <ul className="mt-4 space-y-0.5">
            {repo.changes.map((f) => (
              <li key={f.path}>
                <a
                  href={`#${encodeURIComponent(f.path)}`}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-sunken"
                >
                  {f.reviewed ? (
                    <Check size={14} className="shrink-0 text-add" />
                  ) : (
                    <FileIcon status={f.status} />
                  )}
                  <span className={cx('truncate', f.reviewed && 'text-ink3 line-through')}>
                    {f.path.split('/').pop()}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {done === repo.changes.length && (
            <div className="mt-4 rounded-lg bg-add-soft px-3 py-2 text-[13px] text-add">All files reviewed</div>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1 space-y-4">
        {repo.changes.map((f) => {
          const expanded = isOpen(f.path, f.reviewed)
          return (
            <section
              key={f.path}
              id={encodeURIComponent(f.path)}
              className="overflow-hidden rounded-xl border border-line bg-surface"
            >
              <header
                className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5"
                onClick={() => setOpen((o) => ({ ...o, [f.path]: !expanded }))}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {expanded ? <ChevronDown size={15} className="text-ink3" /> : <ChevronRight size={15} className="text-ink3" />}
                  <FileIcon status={f.status} />
                  <span className="truncate font-mono text-[12px]">{f.path}</span>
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
    </div>
  )
}

export function Timeline({ repo, store }: { repo: Repo; store: GitStore }) {
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const q = query.trim().toLowerCase()
  const list = q
    ? repo.commits.filter((c) => c.hash.startsWith(q) || c.message.toLowerCase().includes(q))
    : repo.commits

  return (
    <div className="mx-auto max-w-3xl">
      <div className="relative">
        <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-ink3" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPicked(null)
          }}
          placeholder="Jump to a commit — paste a hash or type part of a message"
          className="h-12 w-full rounded-xl border border-line2 bg-surface pr-4 pl-11 text-[14px] outline-none focus:border-acc focus:ring-4 focus:ring-acc/15"
        />
      </div>

      <ol className="relative mt-6 border-l border-line2 pl-6">
        {list.map((c) => (
          <li key={c.hash} className="relative pb-3">
            <span
              className={cx(
                'absolute top-3.5 -left-[31px] grid size-3 place-items-center rounded-full border-2 bg-bg',
                c.refs.includes('HEAD') ? 'border-acc bg-acc' : 'border-line2',
              )}
            />
            <button
              onClick={() => setPicked(picked === c.hash ? null : c.hash)}
              className={cx(
                'w-full rounded-xl border px-4 py-3 text-left transition-colors',
                picked === c.hash ? 'border-acc bg-surface' : 'border-transparent hover:border-line hover:bg-surface',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{c.message}</span>
                <Refs refs={c.refs} />
              </div>
              <div className="mt-1 flex items-center gap-2 text-[12px] text-ink3">
                <GitCommitHorizontal size={13} />
                <span className="font-mono text-acc">{short(c.hash)}</span>·<span>{c.author}</span>·<span>{c.when}</span>
              </div>
            </button>
            {picked === c.hash && <InlineBranch repo={repo} commit={c} store={store} onDone={() => setPicked(null)} />}
          </li>
        ))}
        {list.length === 0 && <li className="py-6 text-[13px] text-ink2">No commit matches “{query}”.</li>}
      </ol>
    </div>
  )
}

function InlineBranch({ repo, commit, store, onDone }: { repo: Repo; commit: Commit; store: GitStore; onDone: () => void }) {
  const [name, setName] = useState('')
  const valid = /^[\w./-]+$/.test(name)
  const submit = () => {
    if (!valid) return
    store.createBranch(repo.id, name, commit.hash)
    onDone()
  }
  return (
    <div className="mt-2 flex items-center gap-2 rounded-xl bg-acc-soft p-3">
      <GitBranch size={15} className="shrink-0 text-acc" />
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit()
          if (e.key === 'Escape') onDone()
        }}
        placeholder={`New branch from ${short(commit.hash)}`}
        className="h-8 min-w-0 flex-1 rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc"
      />
      <Button kind="primary" disabled={!valid} onClick={submit}>
        Create and switch
      </Button>
    </div>
  )
}
