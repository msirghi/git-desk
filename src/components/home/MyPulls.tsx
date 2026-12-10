// "Your pull requests" on the start page: each open one with how its checks and review
// stand, so you see at a glance which is green, which failed and which waits on someone.
import { CheckCircle2, CircleDashed, GitPullRequest, Loader2, MessageSquare, XCircle } from 'lucide-react'
import type { PullRequest } from '../../../shared/types.ts'
import { cx, pullHash } from '../../lib/format'
import { ago } from '../../lib/time'
import type { Desk } from '../../useDesk'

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
  required: ['Waiting for review', 'text-ink2'],
}

export function MyPulls({ desk }: { desk: Desk }) {
  const mine = desk.pulls?.mine ?? []
  if (!desk.pulls || !mine.length) return null
  return (
    <section aria-label="Your pull requests">
      <h2 className="text-[17px] font-semibold">Your pull requests</h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {mine.map((p) => {
          const review = p.review && REVIEW[p.review]
          return (
            <li key={`${p.host}/${p.repo}#${p.number}`}>
              <a
                href={pullHash(p)}
                data-nav
                className="flex items-start gap-3 px-1 py-2.5 hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none"
              >
                <GitPullRequest size={15} className={cx('mt-0.5 shrink-0', p.draft ? 'text-ink3' : 'text-acc')} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px]">{p.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-ink3">
                    <span className="font-mono">
                      {p.repo.split('/')[1]}#{p.number}
                    </span>
                    <Checks p={p} />
                    {review && <span className={review[1]}>{review[0]}</span>}
                    {p.conflict && <span className="text-del">Conflicts</span>}
                    {p.draft && <span>Draft</span>}
                    {p.talk > 0 && (
                      <span className="inline-flex items-center gap-1" title="Comments">
                        <MessageSquare size={12} /> {p.talk}
                      </span>
                    )}
                    {p.unresolved > 0 && (
                      <span className="text-warn" title="Review threads nobody resolved yet">
                        {`${p.unresolved} unresolved`}
                      </span>
                    )}
                    <span>{ago(p.updatedAt)}</span>
                  </span>
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
