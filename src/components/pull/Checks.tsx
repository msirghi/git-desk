// The pull request's checks, with the log of a failed GitHub Actions job one click away.
import { useEffect, useState } from 'react'
import { CircleCheck, CircleDot, CircleX, ExternalLink, Loader2, ScrollText, X } from 'lucide-react'
import type { CheckRun } from '../../../shared/types.ts'
import { api, type PullKey } from '../../lib/api'
import { errorText } from '../../lib/notify'

const ICON = {
  success: <CircleCheck size={14} className="text-add" />,
  failure: <CircleX size={14} className="text-del" />,
  pending: <CircleDot size={14} className="text-warn" />,
}

export function Checks({ pr, checks }: { pr: PullKey; checks: CheckRun[] }) {
  const [log, setLog] = useState<CheckRun | null>(null)
  if (!checks.length) return null
  const failed = checks.filter((c) => c.state === 'failure').length
  const pending = checks.filter((c) => c.state === 'pending').length
  const sorted = checks.toSorted((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
  return (
    <details className="mt-6 rounded-xl border border-line bg-surface" open={failed > 0}>
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-2.5 text-[13px]">
        {ICON[failed ? 'failure' : pending ? 'pending' : 'success']}
        <span className="font-medium">Checks</span>
        <span className="text-ink2">
          {failed ? `${failed} failed` : pending ? `${pending} running` : 'all passed'} · {checks.length} in all
        </span>
      </summary>
      <ul className="divide-y divide-line border-t border-line">
        {sorted.map((c) => (
          <li key={c.id} className="flex items-center gap-2 px-4 py-1.5 text-[13px]">
            {ICON[c.state]}
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            {c.state === 'failure' && c.hasLog && (
              <button
                onClick={() => setLog(c)}
                className="flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] text-acc hover:bg-acc-soft"
              >
                <ScrollText size={12} /> Log
              </button>
            )}
            <a
              href={c.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-md p-1 text-ink3 hover:bg-sunken hover:text-ink"
              title="Open on GitHub"
            >
              <ExternalLink size={12} />
            </a>
          </li>
        ))}
      </ul>
      {log && <LogView pr={pr} check={log} onClose={() => setLog(null)} />}
    </details>
  )
}

const order = (c: CheckRun) => (c.state === 'failure' ? 0 : c.state === 'pending' ? 1 : 2)

function LogView({ pr, check, onClose }: { pr: PullKey; check: CheckRun; onClose: () => void }) {
  const [text, setText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    api.checkLog(pr, check.id).then(
      (r) => live && setText(r.log),
      (e) => live && setError(errorText(e)),
    )
    return () => {
      live = false
    }
  }, [pr, check.id])
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-5xl flex-col border-l border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <CircleX size={15} className="text-del" />
          <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{check.name}</span>
          <span className="text-[12px] text-ink3">failed steps, last 600 lines</span>
          <button onClick={onClose} className="rounded-md p-1 text-ink3 hover:bg-sunken hover:text-ink" title="Close">
            <X size={16} />
          </button>
        </div>
        {text === null ? (
          <p className="flex items-center gap-2 p-4 text-[13px] text-ink2">
            {error ?? (
              <>
                <Loader2 size={14} className="animate-spin" /> Reading the log…
              </>
            )}
          </p>
        ) : (
          <pre
            ref={(el) => {
              if (el) el.scrollTop = el.scrollHeight
            }}
            className="thin-scroll min-h-0 flex-1 overflow-auto bg-sunken p-4 font-mono text-[12px] leading-5 whitespace-pre"
          >
            {text || 'The log is empty.'}
          </pre>
        )}
      </div>
    </div>
  )
}
