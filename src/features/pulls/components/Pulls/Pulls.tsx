import { ArrowLeft, Eye, GitPullRequest, Inbox, MessageSquareMore, RefreshCw, X } from 'lucide-react'

import { cx } from '../../../../lib/format'
import { ago } from '../../../../lib/time'
import { useTabNavigation } from '../../../../lib/useTabNavigation'
import { Button, Skeleton } from '../../../../ui'

import { FilterBar } from './FilterBar'
import { Section } from './Section'
import { usePulls } from './usePulls'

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

interface PullsProps {
  repoFilter?: string
  onBack: () => void
  backLabel?: string
}

export function Pulls({ repoFilter, onBack, backLabel = 'Your work' }: PullsProps) {
  const { tab, setTab, onKeyDown } = useTabNavigation(TABS, onBack)
  const { refreshing, pulls, pullsError, filters, list, refresh, lists, count, shown } = usePulls(repoFilter, tab)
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
          onKeyDown={onKeyDown}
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
