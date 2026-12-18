// Under a pull request's title: its state, repository and author on one line; the branches
// and the Jira ticket on the next, each in a chip that keeps its own line short.
import { ArrowLeft, Copy, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft } from 'lucide-react'
import type { PullDetail, PullRequest } from '../../../../../../shared/types.ts'
import { cx } from '../../../../../lib/format'
import { notify } from '../../../../../lib/notify'
import { PullStatus } from '../../PullStatus'
import { IssueChip } from '../../../../../components/jira/IssueChip'

interface PullMetaProps {
  repo: string
  detail: PullDetail
  summary?: PullRequest
}

export function PullMeta({ repo, detail, summary }: PullMetaProps) {
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-ink2">
        <StateBadge detail={detail} />
        <span className="font-mono text-[12px]">{repo}</span>
        <span className="text-ink3">·</span>
        <span>
          by <span className="text-ink">{detail.author}</span>
        </span>
        {summary && (
          <>
            <span className="text-ink3">·</span>
            <PullStatus pull={summary} labelled />
          </>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Branches base={detail.baseRef} head={detail.headRef} />
        <span className="inline-flex max-w-full min-w-0">
          <IssueChip text={`${detail.headRef} ${detail.title}`} withSummary />
        </span>
      </div>
    </>
  )
}

function StateBadge({ detail }: { detail: PullDetail }) {
  const [label, Icon, tone] =
    detail.state === 'merged'
      ? (['Merged', GitMerge, 'bg-acc-soft text-acc'] as const)
      : detail.state === 'closed'
        ? (['Closed', GitPullRequestClosed, 'bg-del-soft text-del'] as const)
        : detail.draft
          ? (['Draft', GitPullRequestDraft, 'bg-sunken text-ink2'] as const)
          : (['Open', GitPullRequest, 'bg-add-soft text-add'] as const)
  return (
    <span
      className={cx('inline-flex items-center gap-1 rounded-full py-0.5 pr-2 pl-1.5 text-[12px] font-medium', tone)}
    >
      <Icon size={13} /> {label}
    </span>
  )
}

/** base ← head, as GitHub writes it. Click the head branch to copy its name. */
function Branches({ base, head }: { base: string; head: string }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 font-mono text-[12px]">
      <span className="shrink-0 rounded-md bg-sunken px-1.5 py-0.5 text-ink2">{base}</span>
      <ArrowLeft size={12} className="shrink-0 text-ink3" aria-label="from" />
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard.writeText(head).then(
            () => notify(`Copied ${head}`),
            () => notify('Could not copy the branch name', 'error'),
          )
        }
        title={`Copy ${head}`}
        className="group inline-flex min-w-0 items-center gap-1 rounded-md bg-sunken px-1.5 py-0.5 text-ink hover:ring-1 hover:ring-line2"
      >
        <span className="truncate">{head}</span>
        <Copy size={11} className="shrink-0 text-ink3 opacity-0 group-hover:opacity-100" />
      </button>
    </span>
  )
}
