import type { BranchTest } from '../../../../../../shared/types/index.ts'

import { ago } from '../../../../../lib/time'

interface SummaryProps {
  plan: BranchTest
}

export function Summary({ plan }: SummaryProps) {
  const n = plan.files.length
  return (
    <ul className="mt-3 space-y-1 text-[13px] text-ink2">
      <li>
        <span className="font-mono text-ink">{plan.branch}</span>
        {plan.scope === 'uncommitted' ? (
          ', not committed yet'
        ) : plan.mergeBase ? (
          <>
            {' '}
            since it left <span className="font-mono">{plan.base}</span>
          </>
        ) : (
          ' (uncommitted changes only)'
        )}
        : {n} {n === 1 ? 'file' : 'files'}
        {plan.scope === 'branch' && plan.commits.length
          ? `, ${plan.commits.length} ${plan.commits.length === 1 ? 'commit' : 'commits'}`
          : ''}
        {n > 0 && (
          <details className="mt-0.5">
            <summary className="cursor-pointer text-[12px] text-ink3">Which files</summary>
            <ul className="thin-scroll mt-1 max-h-32 overflow-y-auto font-mono text-[11px] text-ink2">
              {plan.files.map((f) => (
                <li key={f.path}>
                  <span className="inline-block w-4 text-ink3">{f.status}</span>
                  {f.path}
                </li>
              ))}
            </ul>
          </details>
        )}
      </li>
      <li>
        {plan.ticket ? (
          <>
            Ticket{' '}
            <a href={plan.ticket.url} target="_blank" rel="noreferrer" className="font-mono text-acc hover:underline">
              {plan.ticket.key}
            </a>
            : {plan.ticket.summary}
          </>
        ) : plan.ticketError ? (
          <span className="text-warn">Ticket not read: {plan.ticketError}</span>
        ) : (
          'No ticket in the branch name: Copilot judges from the changes'
        )}
      </li>
      {plan.lastFailed && (
        <li className="text-warn">
          The last test, {ago(plan.lastFailed.ended)}, found {plan.lastFailed.failed}{' '}
          {plan.lastFailed.failed === 1 ? 'problem' : 'problems'}: they are in the task, to check first.
        </li>
      )}
      {!n && (
        <li className="text-warn">
          {plan.scope === 'uncommitted' ? 'Nothing is uncommitted now.' : 'Nothing changed on this branch yet.'}
        </li>
      )}
    </ul>
  )
}
