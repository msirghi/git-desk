import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import type { RepoSummary, SyncOp } from '../../../../../../../../shared/types.ts'
import { ago } from '../../../../../../../lib/time'
import { stale } from '../../../utils'

/** Where a repository stands against its remote and base, or how long its changes have waited. */
export function RepoSync({ r, busy }: { r: RepoSummary; busy?: SyncOp }) {
  if (busy)
    return (
      <span className="inline-flex items-center gap-1 text-[12px] text-ink3">
        <Loader2 size={12} className="animate-spin" />
        {busy === 'fetch' ? 'Fetching' : busy === 'pull' ? 'Pulling' : 'Pushing'}…
      </span>
    )
  if (r.error)
    return (
      <span className="text-[12px] text-del" title={r.error} data-tip-info>
        Can't read
      </span>
    )
  const parts: ReactNode[] = []
  if (r.behind > 0)
    parts.push(
      <span
        key="b"
        className="text-ink2"
        title={`${r.behind} ${r.behind === 1 ? 'commit' : 'commits'} on the remote to pull`}
        data-tip-info
      >
        ↓{r.behind}
      </span>,
    )
  if (r.ahead > 0)
    parts.push(
      <span
        key="a"
        className="text-ink2"
        title={`${r.ahead} local ${r.ahead === 1 ? 'commit' : 'commits'} to push`}
        data-tip-info
      >
        ↑{r.ahead}
      </span>,
    )
  if (r.baseBehind)
    parts.push(
      <span
        key="base"
        className="truncate text-ink3"
        title={`origin/${r.base} has ${r.baseBehind} ${r.baseBehind === 1 ? 'commit' : 'commits'} this branch doesn't have yet: merge or rebase ${r.base} to catch up`}
        data-tip-info
      >
        {`${r.baseBehind} behind ${r.base}`}
      </span>,
    )
  else if (stale(r))
    parts.push(
      <span
        key="s"
        className="truncate text-warn"
        title="Uncommitted changes lying here for a while: commit, stash or discard them"
        data-tip-info
      >
        {`left ${ago(r.changedSince)}`}
      </span>,
    )
  return <span className="flex min-w-0 items-center gap-1.5 text-[12px] whitespace-nowrap tabular-nums">{parts}</span>
}
