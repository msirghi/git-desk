// "Pull requests" on the start page: the ones waiting for your review (the longest waiting
// first), then your own with how their checks and review stand. One line each.
import { CheckCircle2, CircleDashed, Eye, GitPullRequest, Loader2, MessageSquare, XCircle } from 'lucide-react'
import type { PullRequest } from '../../../shared/types.ts'
import { cx, pullHash } from '../../lib/format'
import { ago, waited } from '../../lib/time'
import type { Desk } from '../../useDesk'

const DAY = 24 * 3600_000

function Checks({ p }: { p: PullRequest }) {
  if (p.checks === 'failure')
    return (
      <span className="inline-flex items-center gap-1 text-del" title="Checks failed">
        <XCircle size={13} /> Failed
      </span>
    )
  if (p.checks === 'pending')
    return (
      <span className="inline-flex items-center gap-1 text-ink2" title="Checks are running">
        <Loader2 size={13} className="animate-spin" /> Running
      </span>
    )
  if (p.checks === 'success')
    return (
      <span className="inline-flex items-center gap-1 text-add" title="Checks passed">
        <CheckCircle2 size={13} /> Passed
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1 text-ink3" title="No checks on this pull request">
      <CircleDashed size={13} /> No checks
    </span>
  )
}

const REVIEW: Record<NonNullable<PullRequest['review']>, [string, string]> = {
  approved: ['Approved', 'text-add'],
  changes: ['Changes requested', 'text-del'],
  required: ['Waiting for review', 'text-ink3'],
}

const row =
  'flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-line py-2 hover:bg-sunken/60 focus-visible:bg-sunken focus-visible:outline-none @2xl:flex-nowrap'
const ref = (p: PullRequest) => `${p.repo.split('/')[1]}#${p.number}`

function Group({ title, n, children }: { title: string; n: number; children: React.ReactNode }) {
  return (
    <>
      <h3 className="mt-3 mb-0.5 text-[11px] font-semibold tracking-wide text-ink3 uppercase">
        {title} <span className="font-normal tabular-nums">{n}</span>
      </h3>
      <ul>{children}</ul>
    </>
  )
}

export function PullsSection({ desk }: { desk: Desk }) {
  if (!desk.pulls) return null
  const asked = desk.pulls.reviewRequested.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
  const mine = desk.pulls.mine
  // eslint-disable-next-line react-hooks/purity -- the age only needs to be right to the hour
  const now = Date.now()
  return (
    <section aria-label="Pull requests" className="@container">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">
          Pull requests <span className="font-normal text-ink3 tabular-nums">{asked.length + mine.length}</span>
        </h2>
        <a href="#/pulls" className="text-[12px] text-acc hover:underline">
          All pull requests →
        </a>
      </div>
      {!asked.length && !mine.length && (
        <p className="mt-2 text-[13px] text-ink3">Nothing waits for your review, and you have no open pull requests.</p>
      )}
      {asked.length > 0 && (
        <Group title="Waiting for your review" n={asked.length}>
          {asked.map((p) => (
            <li key={pullHash(p)}>
              <a href={pullHash(p)} data-nav className={row}>
                <Eye size={14} className="shrink-0 text-acc" />
                <span className="min-w-[60%] flex-1 truncate text-[13px] @2xl:min-w-0" data-no-translate>
                  {p.title}
                </span>
                <span className="flex shrink-0 items-center gap-3 text-[12px] text-ink3">
                  <span className="font-mono text-[11px]">{ref(p)}</span>
                  <span>{p.author}</span>
                  <span className="tabular-nums">{`+${p.additions} −${p.deletions}`}</span>
                  <span className={cx(now - Date.parse(p.createdAt) > 2 * DAY && 'text-del')}>
                    {`waiting ${waited(p.createdAt)}`}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </Group>
      )}
      {mine.length > 0 && (
        <Group title="Yours" n={mine.length}>
          {mine.map((p) => {
            const review = p.review && REVIEW[p.review]
            return (
              <li key={pullHash(p)}>
                <a href={pullHash(p)} data-nav className={row}>
                  <GitPullRequest size={14} className={cx('shrink-0', p.draft ? 'text-ink3' : 'text-ink2')} />
                  <span className="min-w-[60%] flex-1 truncate text-[13px] @2xl:min-w-0" data-no-translate>
                    {p.title}
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-[12px] text-ink3">
                    <span className="font-mono text-[11px]">{ref(p)}</span>
                    {p.draft && <span>Draft</span>}
                    {p.conflict && <span className="text-del">Conflicts</span>}
                    {review && <span className={review[1]}>{review[0]}</span>}
                    {p.unresolved > 0 && (
                      <span className="text-warn" title="Review threads nobody resolved yet">
                        {`${p.unresolved} unresolved`}
                      </span>
                    )}
                    {p.talk > 0 && (
                      <span className="inline-flex items-center gap-1" title="Comments">
                        <MessageSquare size={12} /> {p.talk}
                      </span>
                    )}
                    <Checks p={p} />
                    <span className="w-20 text-right">{ago(p.updatedAt)}</span>
                  </span>
                </a>
              </li>
            )
          })}
        </Group>
      )}
    </section>
  )
}
