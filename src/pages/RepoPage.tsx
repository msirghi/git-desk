import { useEffect, useState } from 'react'
import { ArrowLeft, Check, ChevronDown, ChevronRight, Columns2, Loader2, Rows2 } from 'lucide-react'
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
    return <Empty icon={<Check size={18} />} title="Nothing to review" text="No uncommitted changes in this repository." />

  const done = files.filter((f) => f.reviewed).length
  const all = done === files.length
  const isOpen = (f: FileChange) => open[f.path] ?? !f.reviewed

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
    <>
      <div className="flex items-center gap-4">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-add transition-all" style={{ width: `${(done / files.length) * 100}%` }} />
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

      <div className="mt-5 space-y-3">
        {files.map((f) => {
          const expanded = isOpen(f)
          const dir = f.path.split('/').slice(0, -1).join('/')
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
    </>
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
