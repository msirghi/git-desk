import type { Deployment, RepoDeploys } from '../../../../../../shared/types.ts'

import { short } from '../../../../../lib/format'

import { JiraLink } from '../../../../../components/jira/IssueChip'

interface LineProps {
  d: Deployment
  repo: RepoDeploys
}

export function Line({ d, repo }: LineProps) {
  return (
    <p className="flex min-w-0 items-baseline gap-2 text-[13px]">
      <a
        href={`${repo.url}/commit/${d.sha}`}
        target="_blank"
        rel="noreferrer"
        title="Open the commit on GitHub"
        className="shrink-0 font-mono text-acc hover:underline"
      >
        {short(d.sha)}
      </a>
      <span className="truncate" title={d.title ?? undefined}>
        {d.title ?? <span className="text-ink3">commit not on GitHub any more</span>}
      </span>
      <JiraLink text={d.title} />
    </p>
  )
}
