// "Pull requests" on the start page: the ones waiting for your review (the longest waiting
// first), then your own. One quiet line each: what it is, where, and only what needs a look
// (failed checks, changes requested, conflicts). The rest is in the line's tooltip.
import { useState } from 'react'
import { CheckCircle2, CircleDashed, Eye, Loader2, XCircle } from 'lucide-react'
import type { PullRequest } from '../../../../../shared/types/index.ts'
import { cx, pullHash } from '../../../../lib/format'
import { ago, waited } from '../../../../lib/time'
import { useDeskContext } from '../../../../app/DeskContext'
import { CARD } from '../../../../ui'

const DAY = 24 * 3600_000
const FIRST = 5

const CHECKS: Record<string, [typeof XCircle, string, string]> = {
  failure: [XCircle, 'text-del', 'Checks failed'],
  pending: [Loader2, 'text-ink3 animate-spin', 'Checks are running'],
  success: [CheckCircle2, 'text-add', 'Checks passed'],
  none: [CircleDashed, 'text-ink3', 'No checks'],
}

const REVIEW: Record<NonNullable<PullRequest['review']>, string> = {
  approved: 'approved',
  changes: 'changes requested',
  required: 'waiting for review',
}

const ref = (p: PullRequest) => `${p.repo.split('/')[1]}#${p.number}`

function Row({
  p,
  icon,
  note,
  tip,
  compact,
}: {
  p: PullRequest
  icon: React.ReactNode
  note?: React.ReactNode
  tip: string
  compact: boolean
}) {
  return (
    <li>
      <a
        href={pullHash(p)}
        data-nav
        data-pull-row
        title={tip}
        data-tip-info
        className={cx(
          '-mx-2 flex min-w-0 items-center gap-2.5 rounded-md px-2 hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none',
          compact ? 'py-1' : 'py-1.5',
        )}
      >
        {icon}
        <span className="min-w-0 flex-1 truncate text-[13px]" data-no-translate>
          {p.title}
        </span>
        {note && <span className="shrink-0 text-[12px]">{note}</span>}
        <span className="w-36 shrink-0 truncate text-right text-[12px] text-ink3" data-no-translate>
          {ref(p)}
        </span>
      </a>
    </li>
  )
}

function Group({ title, items }: { title: string; items: React.ReactNode[] }) {
  const [all, setAll] = useState(false)
  if (!items.length) return null
  return (
    <>
      <h3 className="mt-3 mb-0.5 text-[11px] font-semibold tracking-wide text-ink3 uppercase">
        {title} <span className="font-normal tabular-nums">{items.length}</span>
      </h3>
      <ul>{all ? items : items.slice(0, FIRST)}</ul>
      {items.length > FIRST && (
        <button onClick={() => setAll(!all)} className="mt-0.5 text-[12px] text-ink3 hover:text-ink2">
          {all ? 'Show fewer' : `Show ${items.length - FIRST} more`}
        </button>
      )}
    </>
  )
}

export function PullsSection({ compact = false }: { compact?: boolean }) {
  const desk = useDeskContext()
  if (!desk.pulls) return null
  const asked = desk.pulls.reviewRequested.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
  const mine = desk.pulls.mine
  // eslint-disable-next-line react-hooks/purity -- the age only needs to be right to the hour
  const now = Date.now()

  const waitingRows = asked.map((p) => {
    const long = now - Date.parse(p.createdAt) > 2 * DAY
    return (
      <Row
        key={pullHash(p)}
        p={p}
        compact={compact}
        icon={<Eye size={14} className="shrink-0 text-acc" />}
        note={long && <span className="text-del">{`waiting ${waited(p.createdAt)}`}</span>}
        tip={`${p.title}\n${ref(p)} by ${p.author} · +${p.additions} −${p.deletions} · waiting ${waited(p.createdAt)}`}
      />
    )
  })

  const mineRows = mine.map((p) => {
    const [Icon, tone, said] = CHECKS[p.checks ?? 'none'] ?? CHECKS.none
    const note = p.conflict ? (
      <span className="text-del">conflicts</span>
    ) : p.review === 'changes' ? (
      <span className="text-del">changes requested</span>
    ) : p.unresolved > 0 ? (
      <span className="text-warn">{`${p.unresolved} unresolved`}</span>
    ) : p.draft ? (
      <span className="text-ink3">draft</span>
    ) : null
    const tip = [
      p.title,
      [
        said,
        p.review && REVIEW[p.review],
        p.talk ? `${p.talk} ${p.talk === 1 ? 'comment' : 'comments'}` : null,
        `updated ${ago(p.updatedAt)}`,
      ]
        .filter(Boolean)
        .join(' · '),
    ].join('\n')
    return (
      <Row
        key={pullHash(p)}
        p={p}
        compact={compact}
        icon={<Icon size={14} className={cx('shrink-0', tone)} aria-label={said} />}
        note={note}
        tip={tip}
      />
    )
  })

  return (
    <section aria-label="Pull requests" className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[14px] font-semibold">
          Pull requests <span className="font-normal text-ink3 tabular-nums">{asked.length + mine.length}</span>
        </h2>
        <a href="#/pulls" className="text-[12px] text-ink3 hover:text-acc">
          All →
        </a>
      </div>
      {!asked.length && !mine.length && (
        <p className="mt-2 text-[13px] text-ink3">Nothing waits for your review, and you have no open pull requests.</p>
      )}
      <Group title="Waiting for your review" items={waitingRows} />
      <Group title="Yours" items={mineRows} />
    </section>
  )
}
