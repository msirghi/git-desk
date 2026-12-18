import { Bot } from 'lucide-react'

import { cx } from '../../../../../lib/format'
import { ago } from '../../../../../lib/time'

import { StatusIcon } from '../StatusIcon'
import type { State } from '../types'

interface RunsProps {
  c: State
}

export function Runs({ c }: RunsProps) {
  if (!c.runs.length) return null
  return (
    <div>
      <h3 className="mb-1 flex items-center gap-1.5 text-[13px] font-medium">
        <Bot size={13} /> Runs
      </h3>
      <ul aria-label="Copilot runs" className="flex flex-col gap-0.5">
        {c.runs.slice(0, 10).map((r) => {
          const on = c.job?.id === r.id
          return (
            <li key={r.id}>
              <button
                aria-pressed={on}
                onClick={() => c.setJob(r)}
                title={r.prompt}
                className={cx(
                  'flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px]',
                  on ? 'bg-sunken text-ink' : 'text-ink2 hover:bg-sunken',
                )}
              >
                <StatusIcon status={on ? c.status : r.status} />
                <span className="min-w-0 flex-1 truncate">{r.prompt}</span>
                <span className="shrink-0 text-ink3">{ago(r.started)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
