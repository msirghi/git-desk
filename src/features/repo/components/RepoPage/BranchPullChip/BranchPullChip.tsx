import { GitPullRequest, GitPullRequestDraft } from 'lucide-react'
import type { BranchPull } from '../../../../../../shared/types/index.ts'
import { cx } from '../../../../../lib/format'

export function BranchPullChip({ pull }: { pull: BranchPull }) {
  const state = pull.draft
    ? { tone: 'bg-sunken text-ink2', word: 'Draft' }
    : pull.review === 'approved'
      ? { tone: 'bg-add-soft text-add', word: 'Approved' }
      : pull.review === 'changes'
        ? { tone: 'bg-del-soft text-del', word: 'Changes requested' }
        : { tone: 'bg-acc-soft text-acc', word: 'Open' }
  const Icon = pull.draft ? GitPullRequestDraft : GitPullRequest
  return (
    <a
      href={`#/pull/${pull.host}/${pull.repo}/${pull.number}`}
      title={`#${pull.number} ${pull.title}\n${state.word} · open the pull request`}
      data-tip-info
      className={cx(
        'inline-flex h-[22px] shrink-0 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium tabular-nums hover:brightness-110',
        state.tone,
      )}
    >
      <Icon size={13} /> #{pull.number}
    </a>
  )
}
