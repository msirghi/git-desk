import { useEffect, useState } from 'react'
import { ArrowLeft, Check, ChevronDown, ChevronRight, Columns2, FolderTree, Loader2, Rows2 } from 'lucide-react'
import { FileFilter, FileTree } from '../components/FileTree'
import { matchesFilter, treeOrder } from '../lib/paths'
import type { FileChange, RepoSummary } from '../../shared/types.ts'
import { api } from '../lib/api'
import type { Desk } from '../useDesk'
import { BranchName, DiffView, Empty, FileIcon, LineStats, ReviewCheck, SyncButtons } from '../ui'
import { cx } from '../lib/format'
import { Commits } from './Commits'

export function RepoPage({ repo, desk, onBack }: { repo: RepoSummary; desk: Desk; onBack: () => void }) {
  const [tab, setTab] = useState<'changes' | 'commits'>(repo.changed ? 'changes' : 'commits')

  return (
    <>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> All repositories
      </button>

      {/* Narrow windows: the sync buttons wrap below the title instead of squeezing it. */}
      <div className="mt-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-[min(100%,18rem)] flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight" title={repo.name}>
            {repo.name}
          </h1>
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-ink2">
            <BranchName name={repo.branch} className="min-w-[6rem] shrink text-ink" />
            {repo.detached && <span className="shrink-0 text-warn">(detached)</span>}
            {!repo.detached && repo.branch !== repo.base && (
              <span className="shrink-0 whitespace-nowrap">
                into <span className="font-mono text-[12px]">{repo.base}</span>
              </span>
            )}
          </p>
          <p className="mt-0.5 truncate font-mono text-[12px] text-ink3" title={repo.path}>
            {repo.path.replace(/^\/(Users|home)\/[^/]+/, '~')}
          </p>
        </div>
        <SyncButtons repo={repo} busy={desk.busy[repo.id]} onSync={(op) => void desk.sync(repo.id, op)} />
      </div>

      {repo.error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{repo.error}</div>}

      <div className="mt-6 flex gap-6 border-b border-line">
        {(['changes', 'commits'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cx(
              '-mb-px border-b-2 pb-2.5 text-[14px] font-medium',
              tab === t ? 'border-ink text-ink' : 'border-transparent text-ink3 hover:text-ink2',
            )}
          >
            {t === 'changes' ? `Changes · ${repo.changed}` : 'Commits'}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'changes' ? <Changes repo={repo} desk={desk} /> : <Commits repo={repo} desk={desk} />}
      </div>
    </>
  )
}

function Changes({ repo, desk }: { repo: RepoSummary; desk: Desk }) {
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const { toast, version, bump } = desk
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [split, setSplit] = useState(() => localStorage.getItem('git-desk:split') === '1')
  const [filter, setFilter] = useState('')
  const [treeOpen, setTreeOpen] = useState(false)

  useEffect(() => {
    let stale = false
    api
      .changes(repo.id)
      .then((f) => !stale && setFiles(f))
      .catch((e: Error) => !stale && (setFiles([]), toast(e.message, 'error')))
    return () => {
      stale = true
    }
    // reload after any action and when the window regains focus
  }, [repo.id, version, toast])

  if (!files)
    return (
      <div className="flex items-center gap-2 text-ink2">
        <Loader2 size={16} className="animate-spin" /> Reading changes…
      </div>
    )
  if (!files.length)
    return (
      <Empty icon={<Check size={18} />} title="Nothing to review" text="No uncommitted changes in this repository." />
    )

  const done = files.filter((f) => f.reviewed).length
  const all = done === files.length
  const added = files.reduce((n, f) => n + f.additions, 0)
  const removed = files.reduce((n, f) => n + f.deletions, 0)
  const isOpen = (f: FileChange) => open[f.path] ?? !f.reviewed
  const shown = (filter ? files.filter((f) => matchesFilter(f.path, filter)) : files).toSorted((a, b) =>
    treeOrder(a.path, b.path),
  )

  const jumpTo = (path: string) => {
    setOpen((o) => ({ ...o, [path]: true }))
    setTreeOpen(false)
    requestAnimationFrame(() => document.getElementById(`file:${path}`)?.scrollIntoView({ block: 'start' }))
  }

  const toggle = (f: FileChange) => {
    const value = !f.reviewed
    setFiles((list) => list?.map((x) => (x.path === f.path ? { ...x, reviewed: value } : x)) ?? list)
    setOpen((o) => ({ ...o, [f.path]: !value }))
    api
      .reviewed(repo.id, f.path, f.key, value)
      .then(() => bump())
      .catch((e: Error) => toast(e.message, 'error'))
  }

  const setMode = (v: boolean) => {
    setSplit(v)
    localStorage.setItem('git-desk:split', v ? '1' : '0')
  }

  return (
    <div className="lg:grid lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-6">
      {/* Wide windows: the tree sits on the left and stays in view while you scroll. */}
      <aside className="hidden lg:block">
        <div className="thin-scroll sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto pr-1">
          <Totals files={files.length} added={added} removed={removed} />
          <FileFilter value={filter} onChange={setFilter} />
          <div className="mt-2">
            <FileTree files={shown} onSelect={jumpTo} />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="flex items-center gap-4">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-add transition-all"
              style={{ width: `${(done / files.length) * 100}%` }}
            />
          </div>
          <span className={cx('text-[13px] tabular-nums', all ? 'text-add' : 'text-ink2')}>
            {all ? 'All files reviewed' : `${done} of ${files.length} reviewed`}
          </span>
          <div className="flex rounded-md border border-line2 p-0.5">
            <ModeButton active={!split} onClick={() => setMode(false)} title="Unified">
              <Rows2 size={14} />
            </ModeButton>
            <ModeButton active={split} onClick={() => setMode(true)} title="Side by side">
              <Columns2 size={14} />
            </ModeButton>
          </div>
        </div>

        {/* Narrow windows: filter and an on-demand tree above the diffs. */}
        <div className="mt-4 lg:hidden">
          <Totals files={files.length} added={added} removed={removed} />
        </div>
        <div className="mt-2 flex items-center gap-2 lg:hidden">
          <div className="min-w-0 flex-1">
            <FileFilter value={filter} onChange={setFilter} />
          </div>
          <button
            onClick={() => setTreeOpen(!treeOpen)}
            className={cx(
              'flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[13px]',
              treeOpen ? 'border-acc text-acc' : 'border-line2 text-ink2',
            )}
          >
            <FolderTree size={14} /> Files
          </button>
        </div>
        {treeOpen && (
          <div className="mt-2 rounded-lg border border-line bg-surface p-1 lg:hidden">
            <FileTree files={shown} onSelect={jumpTo} />
          </div>
        )}
        {filter && (
          <p className="mt-3 text-[12px] text-ink3">
            Showing {shown.length} of {files.length} files
          </p>
        )}

        <div className="mt-5 space-y-3">
          {shown.map((f) => {
            const expanded = isOpen(f)
            const dir = f.path.split('/').slice(0, -1).join('/')
            return (
              <section
                key={f.path}
                id={`file:${f.path}`}
                className={cx(
                  'scroll-mt-4 overflow-hidden rounded-xl border bg-surface',
                  f.reviewed ? 'border-line' : 'border-line2',
                )}
              >
                <header
                  className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3"
                  onClick={() => setOpen((o) => ({ ...o, [f.path]: !expanded }))}
                >
                  <span className={cx('flex min-w-0 items-center gap-2', f.reviewed && 'opacity-60')}>
                    {expanded ? (
                      <ChevronDown size={15} className="shrink-0 text-ink3" />
                    ) : (
                      <ChevronRight size={15} className="shrink-0 text-ink3" />
                    )}
                    <FileIcon status={f.status} />
                    <span className="truncate text-[13px] font-medium">{f.path.split('/').pop()}</span>
                    {dir && <span className="hidden truncate text-[12px] text-ink3 sm:inline">{dir}</span>}
                    {f.hunks.length > 0 && <LineStats file={f} />}
                  </span>
                  <ReviewCheck checked={f.reviewed} onToggle={() => toggle(f)} />
                </header>
                {expanded && (
                  <div className="border-t border-line">
                    <DiffView file={f} split={split} />
                  </div>
                )}
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function ModeButton({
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

function Totals({ files, added, removed }: { files: number; added: number; removed: number }) {
  return (
    <div className="mb-2 flex items-baseline gap-2 text-[13px] text-ink2">
      <span>
        {files} changed {files === 1 ? 'file' : 'files'}
      </span>
      <span className="font-mono text-[12px] tabular-nums">
        <span className="text-add">+{added}</span> <span className="text-del">−{removed}</span>
      </span>
    </div>
  )
}
