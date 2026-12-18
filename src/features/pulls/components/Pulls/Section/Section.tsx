import type { PullRequest } from '../../../../../../shared/types/index.ts'

import { PullRow } from '../../PullRow'

interface SectionProps {
  title: string
  hint?: string
  list: PullRequest[]
  empty: string
}

export function Section({ title, hint, list, empty }: SectionProps) {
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
