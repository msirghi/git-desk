import { ChevronDown, ChevronRight } from 'lucide-react'

import type { RepoSummary } from '../../../../../../shared/types.ts'

import { cx } from '../../../../../lib/format'

import { RepoMark } from '../RepoMark'
import { item, here } from '../styles'

interface RepoItemProps {
  r: RepoSummary
  active: boolean
  sub?: boolean
  open?: boolean
  onToggle?: () => void
}

export function RepoItem({ r, active, sub, open, onToggle }: RepoItemProps) {
  // the mark says which repository; a dot on it only when something is off (changes have their count)
  const dot = r.error ? 'bg-del' : r.behind || r.ahead ? 'bg-acc' : null
  const state = r.error
    ? "can't read"
    : r.changed
      ? `${r.changed} uncommitted ${r.changed === 1 ? 'file' : 'files'}`
      : r.behind
        ? `${r.behind} to pull`
        : r.ahead
          ? `${r.ahead} to push`
          : 'up to date'
  return (
    <div className={cx('relative', item, sub && 'h-6 text-[12px]', active && here)}>
      <span className="relative shrink-0">
        <RepoMark name={r.name} sub={sub} />
        {dot && (
          <span aria-hidden className={cx('absolute -top-0.5 -right-0.5 size-1.5 rounded-full ring-2 ring-bg', dot)} />
        )}
      </span>
      <a
        href={`#/repo/${r.id}`}
        aria-current={active ? 'page' : undefined}
        title={`${r.name}: ${r.branch}, ${state}`}
        className="min-w-0 flex-1 truncate after:absolute after:inset-0 after:rounded-md"
        data-no-translate
      >
        {r.name}
      </a>
      {r.changed > 0 ? (
        <span className="shrink-0 text-[11px] text-warn tabular-nums">{r.changed}</span>
      ) : (
        !sub && <span className="max-w-[5rem] shrink-0 truncate font-mono text-[11px] text-ink3">{r.branch}</span>
      )}
      {onToggle && (
        <button
          onClick={onToggle}
          aria-expanded={open}
          title={open ? 'Hide the worktrees' : 'Show the worktrees'}
          className="relative z-10 -mr-1 inline-flex shrink-0 items-center rounded px-0.5 text-[11px] text-ink3 hover:bg-line hover:text-ink"
        >
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
      )}
    </div>
  )
}
