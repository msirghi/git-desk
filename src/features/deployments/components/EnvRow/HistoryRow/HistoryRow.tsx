import type { Deployment, RepoDeploys } from '../../../../../../shared/types.ts'

import { cx, short } from '../../../../../lib/format'
import { ago } from '../../../../../lib/time'

import { JiraLink } from '../../../../../components/jira/IssueChip'
import { DOT, WORD, when } from '../../../deploymentLabels'

interface HistoryRowProps {
  d: Deployment
  repo: RepoDeploys
  current: boolean
}

export function HistoryRow({ d, repo, current }: HistoryRowProps) {
  return (
    <li className="flex min-w-0 items-center gap-2 text-[12px]">
      <span className={cx('size-1.5 shrink-0 rounded-full', DOT[d.state])} title={WORD[d.state]} />
      <a
        href={`${repo.url}/commit/${d.sha}`}
        target="_blank"
        rel="noreferrer"
        className="shrink-0 font-mono text-acc hover:underline"
      >
        {short(d.sha)}
      </a>
      <span className="min-w-0 truncate" title={d.title ?? undefined}>
        {d.title ?? '—'}
      </span>
      <JiraLink text={d.title} />
      <span className="shrink-0 text-ink3" title={when(d.at)} data-tip-info>
        {d.ref && <span className="font-mono">{d.ref}</span>}
        {d.ref && ' · '}
        {ago(d.at)}
        {d.by && ` · ${d.by}`}
      </span>
      {current && <span className="shrink-0 rounded bg-add-soft px-1 text-[11px] text-add">running</span>}
      {d.state === 'failure' && <span className="shrink-0 text-del">failed</span>}
      {d.logUrl && (
        <a href={d.logUrl} target="_blank" rel="noreferrer" className="shrink-0 text-ink3 hover:text-acc">
          log
        </a>
      )}
    </li>
  )
}
