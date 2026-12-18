// Pull requests that involve you, across every repository: waiting for your review,
// ones you reviewed that are still open, and your own.
import { usePageKeys } from '../lib/usePageKeys'
import {
  ArrowLeft,
  CircleCheck,
  CircleDot,
  CircleX,
  Eye,
  GitPullRequest,
  Inbox,
  MessageSquare,
  MessageSquareMore,
  RefreshCw,
  X,
} from 'lucide-react'
import { useState } from 'react'
import type { PullRequest } from '../../shared/types.ts'
import { cx, pullHash } from '../lib/format'
import { ago } from '../lib/time'
import { Button, Skeleton } from '../ui'
import { FilterBar } from './pulls/FilterBar'
import { usePullFilters } from './pulls/usePullFilters'
import { useListNav } from '../lib/useListNav'
import { useDeskContext } from '../app/DeskContext'

type PullsTab = 'all' | 'review' | 'reviewed' | 'mine'
const TABS: PullsTab[] = ['all', 'review', 'reviewed', 'mine']
const LABEL: Record<PullsTab, string> = { all: 'All', review: 'To review', reviewed: 'Reviewed', mine: 'Yours' }
const TAB_ICON: Record<PullsTab, typeof GitPullRequest> = {
  all: Inbox,
  review: Eye,
  reviewed: MessageSquareMore,
  mine: GitPullRequest,
}
const TITLE: Record<PullsTab, string> = {
  all: 'Every pull request that involves you',
  review: 'Waiting for your review',
  reviewed: 'Reviewed by you, still open',
  mine: 'Yours',
}
const HINT: Record<PullsTab, string | undefined> = {
  all: undefined,
  review: 'Oldest first',
  reviewed: 'Open one to see what changed since your review',
  mine: undefined,
}
const EMPTY: Record<PullsTab, string> = {
  all: '',
  review: 'Nobody is waiting for you.',
  reviewed: 'None.',
  mine: 'You have no open pull requests.',
}

export function Pulls({
  repoFilter,
  onBack,
  backLabel = 'Your work',
}: {
  repoFilter?: string
  onBack: () => void
  backLabel?: string
}) {
  const desk = useDeskContext()
  // always opens on the first tab
  const [tab, setTab] = useState<PullsTab>('all')
  // 1–4 open a tab, u goes back
  usePageKeys({
    ...Object.fromEntries(TABS.map((t, i) => [String(i + 1), () => setTab(t)])),
    u: onBack,
  })
  const [refreshing, setRefreshing] = useState(false)
  const { pulls, pullsError } = desk
  const filters = usePullFilters(repoFilter)
  const list = useListNav<HTMLDivElement>({ primary: true })
  const only = filters.apply

  const refresh = async () => {
    setRefreshing(true)
    await desk.loadPulls(true)
    setRefreshing(false)
  }

  const lists: Record<Exclude<PullsTab, 'all'>, PullRequest[]> = {
    review: pulls ? only(pulls.reviewRequested) : [],
    reviewed: pulls ? only(pulls.reviewed) : [],
    mine: pulls ? only(pulls.mine) : [],
  }
  const count = (t: PullsTab) =>
    t === 'all' ? lists.review.length + lists.reviewed.length + lists.mine.length : lists[t].length
  // "All" leaves out the empty groups; one line says so when every group is empty.
  const shown = tab === 'all' ? (['review', 'reviewed', 'mine'] as const).filter((t) => lists[t].length) : [tab]
  const sections = shown.map((t) => (
    <Section key={t} title={TITLE[t]} hint={HINT[t]} list={lists[t]} empty={EMPTY[t]} />
  ))

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <button
          onClick={onBack}
          className="-ml-1 flex shrink-0 items-center gap-1 text-[13px] text-ink2 hover:text-ink"
        >
          <ArrowLeft size={14} /> {backLabel}
        </button>
        <span aria-hidden="true" className="text-ink3">
          /
        </span>
        <h1 className="px-1 text-xl font-semibold tracking-tight">Pull requests</h1>
        {repoFilter && (
          <a
            href="#/pulls"
            title="Show pull requests from every repository"
            className="inline-flex items-center gap-1 rounded-md bg-sunken px-2 py-0.5 font-mono text-[12px] text-ink2 hover:text-ink"
          >
            {repoFilter} <X size={12} />
          </a>
        )}
        <span className="text-[13px] text-ink3">
          {pulls ? (
            <>
              as <span className="text-ink2">{pulls.login}</span> · updated {ago(pulls.fetchedAt)}
            </>
          ) : (
            'through the GitHub CLI (gh)'
          )}
        </span>
        <Button className="ml-auto" onClick={() => void refresh()} disabled={refreshing}>
          <RefreshCw size={14} className={cx(refreshing && 'animate-spin')} /> Refresh
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div
          role="tablist"
          aria-label="Pull requests"
          onKeyDown={(e) => {
            // ← → move between tabs, Home / End to the first / last
            const i = TABS.indexOf(tab)
            const to =
              e.key === 'ArrowRight'
                ? (i + 1) % TABS.length
                : e.key === 'ArrowLeft'
                  ? (i - 1 + TABS.length) % TABS.length
                  : e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? TABS.length - 1
                      : -1
            if (to < 0) return
            e.preventDefault()
            setTab(TABS[to])
            e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus()
          }}
          className="flex gap-0.5 rounded-lg bg-sunken p-[3px]"
        >
          {TABS.map((t, i) => {
            const Icon = TAB_ICON[t]
            return (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                aria-keyshortcuts={String(i + 1)}
                tabIndex={tab === t ? 0 : -1}
                onClick={() => setTab(t)}
                title={`${TITLE[t]} (${i + 1})`}
                className={cx(
                  'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium whitespace-nowrap',
                  tab === t ? 'bg-surface text-ink ring-1 ring-line2' : 'text-ink3 hover:text-ink2',
                )}
              >
                <Icon size={14} className="shrink-0 opacity-80" />
                {LABEL[t]}
                {pulls && (
                  <span
                    className={cx(
                      'tabular-nums',
                      t === 'review' && count(t) > 0 ? 'text-warn' : 'font-normal text-ink3',
                    )}
                  >
                    {count(t)}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {pulls && (
          <FilterBar
            all={[...pulls.reviewRequested, ...pulls.reviewed, ...pulls.mine]}
            f={filters.f}
            set={filters.set}
            active={filters.active}
            reset={filters.reset}
            repoFixed={repoFilter}
          />
        )}
      </div>
      <div className="mt-3 border-t border-line" />

      {pullsError && !pulls && (
        <div className="mt-6 rounded-lg bg-warn-soft px-4 py-3 text-[13px] text-warn">{pullsError}</div>
      )}
      {!pulls && !pullsError && (
        <div className="mt-6">
          <Skeleton rows={5} label="Asking GitHub" />
        </div>
      )}

      {pulls && (
        <div ref={list} className="mt-6 [&>section+section]:mt-10">
          {sections.length ? (
            sections
          ) : (
            <p className="text-[13px] text-ink2">
              {filters.active ? 'Nothing matches these filters.' : 'Nothing involves you right now.'}
            </p>
          )}
        </div>
      )}
    </>
  )
}

function Section({ title, hint, list, empty }: { title: string; hint?: string; list: PullRequest[]; empty: string }) {
  return (
    <section>
      <div className="flex items-baseline gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <span className="text-[13px] text-ink3 tabular-nums">{list.length}</span>
        {hint && list.length > 0 && <span className="text-[12px] text-ink3">· {hint}</span>}
      </div>
      {list.length ? (
        <ul aria-label={title} className="mt-3 divide-y divide-line border-y border-line">
          {list.map((p) => (
            <PullRow key={`${p.host}/${p.repo}#${p.number}`} pull={p} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-ink2">{empty}</p>
      )}
    </section>
  )
}

export function PullRow({ pull: p }: { pull: PullRequest }) {
  return (
    <li>
      <a href={pullHash(p)} data-nav className="group flex items-start gap-3 py-2.5 hover:bg-sunken/50">
        <GitPullRequest size={16} className={cx('mt-0.5 shrink-0', p.draft ? 'text-ink3' : 'text-add')} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[14px] font-medium group-hover:text-acc">{p.title}</span>
            {p.draft && <Badge tone="muted">Draft</Badge>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink3">
            <span className="font-mono">
              {p.repo}#{p.number}
            </span>
            <span>
              by {p.author} · {ago(p.createdAt)}
            </span>
            <span className="font-mono tabular-nums">
              <span className="text-add">+{p.additions}</span> <span className="text-del">−{p.deletions}</span>
            </span>
            {p.comments > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <MessageSquare size={12} /> {p.comments}
              </span>
            )}
          </div>
        </div>
        <PullStatus pull={p} />
      </a>
    </li>
  )
}

/** `labelled`: say what the checks did in words too, where there is room (a pull request's page). */
export function PullStatus({ pull: p, labelled = false }: { pull: PullRequest; labelled?: boolean }) {
  const words = !labelled
    ? null
    : p.checks === 'success'
      ? 'Checks passed'
      : p.checks === 'failure'
        ? 'Checks failed'
        : p.checks === 'pending'
          ? 'Checks running'
          : null
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
      {p.conflict && <Badge tone="bad">Conflicts</Badge>}
      {p.review === 'approved' && <Badge tone="good">Approved</Badge>}
      {p.review === 'changes' && <Badge tone="bad">Changes requested</Badge>}
      {p.checks === 'success' && <CircleCheck size={15} className="text-add" aria-label="Checks passed" />}
      {p.checks === 'failure' && <CircleX size={15} className="text-del" aria-label="Checks failed" />}
      {p.checks === 'pending' && <CircleDot size={15} className="text-warn" aria-label="Checks running" />}
      {words && <span className="text-[13px] text-ink2">{words}</span>}
    </div>
  )
}

function Badge({ tone, children }: { tone: 'good' | 'bad' | 'muted'; children: React.ReactNode }) {
  return (
    <span
      className={cx(
        'rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
        tone === 'good' && 'bg-add-soft text-add',
        tone === 'bad' && 'bg-del-soft text-del',
        tone === 'muted' && 'bg-sunken text-ink3',
      )}
    >
      {children}
    </span>
  )
}
