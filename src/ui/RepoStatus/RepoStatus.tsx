import { CircleAlert, CircleCheck, Loader2 } from 'lucide-react'
import type { RepoSummary, SyncOp } from '../../../shared/types/index.ts'

/** One-glance status: ↓ behind, ↑ ahead, • local changes, or "Up to date". */
export function RepoStatus({ repo, busy }: { repo: RepoSummary; busy?: SyncOp }) {
  if (busy)
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[12px] whitespace-nowrap text-ink3">
        <Loader2 size={12} className="animate-spin" />{' '}
        {busy === 'fetch' ? 'Fetching' : busy === 'pull' ? 'Pulling' : 'Pushing'}…
      </span>
    )
  if (repo.error)
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1 text-[12px] whitespace-nowrap text-del"
        title={repo.error}
      >
        <CircleAlert size={12} /> Can't read
      </span>
    )
  const clean = !repo.ahead && !repo.behind && !repo.changed && !repo.baseBehind
  if (clean)
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[12px] whitespace-nowrap text-ink3">
        <CircleCheck size={12} /> Up to date
      </span>
    )
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] whitespace-nowrap tabular-nums">
      {repo.behind > 0 && (
        <span
          className="text-warn"
          title={`${repo.behind} ${repo.behind === 1 ? 'commit' : 'commits'} on the remote to pull`}
        >
          ↓{repo.behind}
        </span>
      )}
      {!!repo.baseBehind && (
        <span
          className="text-ink3"
          title={`origin/${repo.base} has ${repo.baseBehind} ${repo.baseBehind === 1 ? 'commit' : 'commits'} this branch doesn't have yet: merge or rebase ${repo.base} to catch up`}
        >
          {`${repo.baseBehind} behind ${repo.base}`}
        </span>
      )}
      {repo.ahead > 0 && (
        <span className="text-acc" title={`${repo.ahead} local ${repo.ahead === 1 ? 'commit' : 'commits'} to push`}>
          ↑{repo.ahead}
        </span>
      )}
      {repo.changed > 0 && (
        <span className="text-ink2" title={`${repo.changed} uncommitted ${repo.changed === 1 ? 'file' : 'files'}`}>
          ● {repo.changed}
        </span>
      )}
    </span>
  )
}
