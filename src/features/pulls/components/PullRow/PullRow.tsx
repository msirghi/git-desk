import { GitPullRequest, MessageSquare } from 'lucide-react'

import type { PullRequest } from '../../../../../shared/types/index.ts'

import { cx, pullHash } from '../../../../lib/format'
import { ago } from '../../../../lib/time'

import { Badge } from '../Badge'
import { PullStatus } from '../PullStatus'

interface PullRowProps {
  pull: PullRequest
}

export function PullRow({ pull: p }: PullRowProps) {
  return (
    <li>
      <a href={pullHash(p)} data-nav data-pull-row className="group flex items-start gap-3 py-2.5 hover:bg-sunken/50">
        <GitPullRequest size={16} className={cx('mt-0.5 shrink-0', p.draft ? 'text-ink3' : 'text-add')} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[14px] font-medium group-hover:text-acc">{p.title}</span>
            {p.draft && <Badge tone="muted">Draft</Badge>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink3">
            <span className="font-mono">
              {p.repo}#{p.number}
            </span>
            <span>
              by {p.author} · {ago(p.createdAt)}
            </span>
            <span className="font-mono tabular-nums">
              <span className="text-add">+{p.additions}</span> <span className="text-del">−{p.deletions}</span>
            </span>
            {p.comments > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <MessageSquare size={12} /> {p.comments}
              </span>
            )}
          </div>
        </div>
        <PullStatus pull={p} />
      </a>
    </li>
  )
}

/** `labelled`: say what the checks did in words too, where there is room (a pull request's page). */
