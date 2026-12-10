// Pull requests that involve you, across every repository: waiting for your review,
// ones you reviewed that are still open, and your own.
import { usePageKeys } from '../lib/usePageKeys'
import {
  ArrowLeft,
  CircleCheck,
  CircleDot,
  CircleX,
  GitPullRequest,
  Loader2,
  MessageSquare,
  RefreshCw,
} from 'lucide-react'
import { useState } from 'react'
import type { PullRequest } from '../../shared/types.ts'
import { cx, pullHash } from '../lib/format'
import { ago } from '../lib/time'
import type { Desk } from '../useDesk'
import { Button } from '../ui'
import { FilterBar } from './pulls/FilterBar'
import { usePullFilters } from './pulls/usePullFilters'
import { useListNav } from '../lib/useListNav'

export function Pulls({ desk, repoFilter, onBack }: { desk: Desk; repoFilter?: string; onBack: () => void }) {
  usePageKeys({ u: onBack })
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

  return (
    <>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> All repositories
      </button>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pull requests</h1>
          <p className="mt-1 text-[13px] text-ink2">
            {repoFilter ? (
              <>
                In <span className="font-mono">{repoFilter}</span> ·{' '}
                <a href="#/pulls" className="text-acc hover:underline">
                  show all
                </a>
              </>
            ) : pulls ? (
              <>
                Signed in to GitHub as <span className="font-medium text-ink">{pulls.login}</span> · updated{' '}
                {ago(pulls.fetchedAt)}
              </>
            ) : (
              'Through the GitHub CLI (gh)'
            )}
          </p>
        </div>
        <Button onClick={() => void refresh()} disabled={refreshing}>
          <RefreshCw size={14} className={cx(refreshing && 'animate-spin')} /> Refresh
        </Button>
      </div>

      {pullsError && !pulls && (
        <div className="mt-6 rounded-lg bg-warn-soft px-4 py-3 text-[13px] text-warn">{pullsError}</div>
      )}
      {!pulls && !pullsError && (
        <div className="mt-8 flex items-center gap-2 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Asking GitHub…
        </div>
      )}

      {pulls && (
        <div ref={list}>
          <FilterBar
            all={[...pulls.reviewRequested, ...pulls.reviewed, ...pulls.mine]}
            f={filters.f}
            set={filters.set}
            active={filters.active}
            reset={filters.reset}
            repoFixed={repoFilter}
          />
          <Section
            title="Waiting for your review"
            hint="Oldest first"
            list={only(pulls.reviewRequested)}
            empty="Nobody is waiting for you."
          />
          <Section
            title="Reviewed by you, still open"
            hint="Open one to see what changed since your review"
            list={only(pulls.reviewed)}
            empty="None."
          />
          <Section title="Yours" list={only(pulls.mine)} empty="You have no open pull requests." />
        </div>
      )}
    </>
  )
}

function Section({ title, hint, list, empty }: { title: string; hint?: string; list: PullRequest[]; empty: string }) {
  return (
    <section className="mt-10">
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
      <a href={pullHash(p)} data-nav className="group flex items-start gap-3 py-3 hover:bg-sunken/50">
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

export function PullStatus({ pull: p }: { pull: PullRequest }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
      {p.conflict && <Badge tone="bad">Conflicts</Badge>}
      {p.review === 'approved' && <Badge tone="good">Approved</Badge>}
      {p.review === 'changes' && <Badge tone="bad">Changes requested</Badge>}
      {p.checks === 'success' && <CircleCheck size={15} className="text-add" aria-label="Checks passed" />}
      {p.checks === 'failure' && <CircleX size={15} className="text-del" aria-label="Checks failed" />}
      {p.checks === 'pending' && <CircleDot size={15} className="text-warn" aria-label="Checks running" />}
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
