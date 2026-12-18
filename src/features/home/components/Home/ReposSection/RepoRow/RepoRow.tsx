import { ChevronDown, ChevronRight, Eye, EyeOff, GitPullRequest, Star } from 'lucide-react'
import type { RepoSummary } from '../../../../../../../shared/types.ts'
import { useDeskContext } from '../../../../../../app/DeskContext'
import { IssueChip } from '../../../../../../components/jira/IssueChip'
import { toggleFavorite } from '../../../../../../lib/favorites'
import { cx } from '../../../../../../lib/format'
import { setRepoHidden } from '../../../../../../lib/hiddenRepos'
import { ago } from '../../../../../../lib/time'
import { DeployDot } from '../../../../../../pages/Deployments'
import { BranchName, SyncButtons } from '../../../../../../ui'
import type { RepoList } from '../../useRepoList'
import { DAY } from '../../utils'
import { RepoSync } from './RepoSync'

interface RepoRowProps {
  r: RepoSummary
  /** Its worktrees, shown under it when open. */
  wt?: RepoSummary[]
  open?: boolean
  list: RepoList
  onOpen: (id: string) => void
}

/** One repository: the whole row opens it; f / p / P fetch, pull, push it; s stars it; h hides it. */
export function RepoRow({ r, wt = [], open = false, list, onOpen }: RepoRowProps) {
  const desk = useDeskContext()
  const { hidden, favs, order, compact, now, deploys, movable, prsOf, treeParent, toggleTree } = list
  const isHidden = hidden.includes(r.id)
  const sub = !!treeParent(r)
  return (
    <li
      key={r.id}
      {...(movable(r.id) && !isHidden && !sub ? order.props(r.id) : {})}
      className={cx(
        'group relative flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line px-2 hover:bg-surface @min-[38rem]:flex-nowrap',
        compact ? 'min-h-9 py-1' : 'min-h-11 py-1.5',
        sub && 'pl-8',
        movable(r.id) && order.line(r.id),
        isHidden && 'opacity-70',
      )}
    >
      <button
        onClick={() => toggleFavorite(r.id)}
        aria-pressed={favs.includes(r.id)}
        title={
          favs.includes(r.id)
            ? 'Remove from favorites (s). Drag the row, or ⌥↑ ⌥↓, to reorder favorites'
            : 'Add to favorites: it stays at the top (s)'
        }
        className={cx(
          'relative z-10 w-5 shrink-0 rounded p-0.5 hover:bg-sunken',
          favs.includes(r.id) ? 'text-warn' : 'text-ink3 opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
        )}
      >
        <Star size={14} fill={favs.includes(r.id) ? 'currentColor' : 'none'} />
      </button>
      <span className="flex min-w-0 flex-1 items-center gap-2 @min-[38rem]:w-40 @min-[38rem]:flex-none">
        {/* The whole row opens the repository; f / p / P fetch, pull, push it; s stars it; h hides it. */}
        <a
          href={`#/repo/${r.id}`}
          data-nav
          onClick={(e) => {
            e.preventDefault()
            onOpen(r.id)
          }}
          onKeyDown={(e) => {
            const row = e.currentTarget
            if (movable(r.id) && order.onKey(r.id, e)) {
              // the row moved: keep the focus on it
              requestAnimationFrame(() => row.focus())
              return
            }
            if (e.metaKey || e.ctrlKey || e.altKey) return
            if (e.key === 's') {
              e.preventDefault()
              toggleFavorite(r.id)
              return
            }
            if (e.key === 'h') {
              e.preventDefault()
              setRepoHidden(r.id, !isHidden)
              return
            }
            const op = e.key === 'f' ? 'fetch' : e.key === 'p' ? 'pull' : e.key === 'P' ? 'push' : null
            if (!op) return
            e.preventDefault()
            void desk.sync(r.id, op)
          }}
          aria-keyshortcuts="f p Shift+P s h"
          className={cx(
            'min-w-0 truncate rounded outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-acc',
            sub ? 'text-[13px] text-ink2' : 'font-medium',
          )}
        >
          {r.name}
        </a>
        {prsOf(r.id) > 0 && (
          <a
            href={`#/pulls?repo=${encodeURIComponent(r.remote ?? '')}`}
            title="Open pull requests that involve you"
            aria-label={`${prsOf(r.id)} open pull requests that involve you`}
            className="relative z-10 inline-flex shrink-0 items-center gap-0.5 rounded px-1 text-[11px] text-ink3 hover:bg-sunken hover:text-acc"
          >
            <GitPullRequest size={11} /> {prsOf(r.id)}
          </a>
        )}
        {wt.length > 0 && (
          <button
            onClick={() => toggleTree(r.id)}
            aria-expanded={open}
            title={open ? 'Fold the worktrees away' : `Show its ${wt.length} worktrees`}
            className="relative z-10 inline-flex shrink-0 items-center gap-0.5 rounded px-1 text-[11px] text-ink3 hover:bg-sunken hover:text-ink"
          >
            +{wt.length} {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          </button>
        )}
      </span>
      <span className="order-last flex w-full min-w-0 pl-8 @min-[38rem]:pl-0 items-center gap-2 text-ink3 @min-[38rem]:order-none @min-[38rem]:w-auto @min-[38rem]:flex-1">
        {r.branch !== r.base && <BranchName name={r.branch} className="min-w-0 shrink" />}
        <IssueChip text={r.branch} statusOnly />
        <span className="relative z-10 ml-auto hidden shrink-0 items-center gap-0.5 group-focus-within:flex group-hover:flex">
          <SyncButtons repo={r} busy={desk.busy[r.id]} compact onSync={(op) => void desk.sync(r.id, op)} />
          <button
            onClick={() => setRepoHidden(r.id, !isHidden)}
            title={isHidden ? 'Show it on the start page again (h)' : 'Hide it from the start page and the sidebar (h)'}
            aria-label={isHidden ? `Show ${r.name} again` : `Hide ${r.name}`}
            className="rounded p-1 text-ink3 hover:bg-sunken hover:text-ink"
          >
            {isHidden ? <Eye size={14} /> : <EyeOff size={14} />}
          </button>
        </span>
      </span>
      <span className="shrink-0 text-[12px] tabular-nums @min-[38rem]:w-24">
        {r.changed > 0 && (
          <span
            className="font-mono text-[11px] text-ink3"
            title={`${r.changed} uncommitted ${r.changed === 1 ? 'file' : 'files'}`}
            data-tip-info
          >
            {r.added > 0 || r.removed > 0 ? (
              <>
                <span className="text-add/80">+{r.added}</span> <span className="text-del/80">−{r.removed}</span>
              </>
            ) : (
              `${r.changed} ${r.changed === 1 ? 'file' : 'files'}`
            )}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-2 @min-[38rem]:w-28">
        <RepoSync r={r} busy={desk.busy[r.id]} />
        <DeployDot repo={deploys?.find((d) => d.repoId === r.id)} />
      </span>
      <span className="hidden w-24 shrink-0 truncate text-[12px] text-ink3 @4xl:block" title="Last fetch">
        {r.lastFetched && now - Date.parse(r.lastFetched) > DAY ? ago(r.lastFetched) : ''}
      </span>
      <span className="ml-auto flex shrink-0 items-center justify-end gap-2 @min-[38rem]:ml-0 @min-[38rem]:w-24">
        {isHidden ? (
          <button
            onClick={() => setRepoHidden(r.id, false)}
            className="relative z-10 rounded-md px-2 py-0.5 text-[12px] font-medium text-acc hover:bg-acc-soft"
          >
            Show again
          </button>
        ) : (
          r.toReview > 0 && (
            <span className="rounded-md bg-acc-soft px-2 py-0.5 text-[12px] font-medium whitespace-nowrap text-acc">
              Review {r.toReview}
            </span>
          )
        )}
        <ChevronRight size={15} className="text-ink3" />
      </span>
    </li>
  )
}
