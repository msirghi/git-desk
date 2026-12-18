import { CircleCheck, CircleDot, CircleX } from 'lucide-react'

import type { PullRequest } from '../../../../../shared/types/index.ts'

import { Badge } from '../Badge'

interface PullStatusProps {
  pull: PullRequest
  labelled?: boolean
}

export function PullStatus({ pull: p, labelled = false }: PullStatusProps) {
  const words = !labelled
    ? null
    : p.checks === 'success'
      ? 'Checks passed'
      : p.checks === 'failure'
        ? 'Checks failed'
        : p.checks === 'pending'
          ? 'Checks running'
          : null
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
      {p.conflict && <Badge tone="bad">Conflicts</Badge>}
      {p.review === 'approved' && <Badge tone="good">Approved</Badge>}
      {p.review === 'changes' && <Badge tone="bad">Changes requested</Badge>}
      {p.checks === 'success' && <CircleCheck size={15} className="text-add" aria-label="Checks passed" />}
      {p.checks === 'failure' && <CircleX size={15} className="text-del" aria-label="Checks failed" />}
      {p.checks === 'pending' && <CircleDot size={15} className="text-warn" aria-label="Checks running" />}
      {words && <span className="text-[13px] text-ink2">{words}</span>}
    </div>
  )
}
