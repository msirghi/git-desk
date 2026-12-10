// "Waiting for your review" on the start page: pull requests someone asked you to review,
// the longest waiting first, with how long each has waited.
import { GitPullRequest } from 'lucide-react'
import { cx, pullHash } from '../../lib/format'
import { waited } from '../../lib/time'
import type { Desk } from '../../useDesk'

const DAY = 24 * 3600_000

export function WaitingReviews({ desk }: { desk: Desk }) {
  const asked = (desk.pulls?.reviewRequested ?? []).toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
  if (!asked.length) return null
  return (
    <section aria-label="Waiting for your review">
      <h2 className="text-[17px] font-semibold">
        Waiting for your review <span className="font-normal text-ink3 tabular-nums">{asked.length}</span>
      </h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {asked.map((p) => {
          // eslint-disable-next-line react-hooks/purity -- the age only needs to be right to the hour
          const old = Date.now() - Date.parse(p.createdAt) > 2 * DAY
          return (
            <li key={pullHash(p)}>
              <a
                href={pullHash(p)}
                data-nav
                className="flex items-start gap-3 px-1 py-2.5 hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none"
              >
                <GitPullRequest size={15} className="mt-0.5 shrink-0 text-acc" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px]">{p.title}</span>
                  <span className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-ink3">
                    <span className="font-mono">{`${p.repo.split('/')[1]}#${p.number}`}</span>
                    <span>{p.author}</span>
                    <span className="tabular-nums">{`+${p.additions} −${p.deletions}`}</span>
                  </span>
                </span>
                <span className={cx('shrink-0 text-[12px]', old ? 'text-del' : 'text-ink3')}>
                  {`waiting ${waited(p.createdAt)}`}
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
