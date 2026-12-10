// Rewrite the latest commits with the mouse: drag to reorder, then pick, reword, squash
// (join into the commit above, keeping both messages), fixup (join, drop this message)
// or drop each one. Runs as one `git rebase -i`, local changes are put aside meanwhile.
import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, History, Loader2 } from 'lucide-react'
import type { Commit, RebaseStep, RepoSummary } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { cx, short } from '../../lib/format'
import type { Desk } from '../../useDesk'
import { Button } from '../../ui'
import { useRebasePlan } from './useRebasePlan'

const ACTIONS: { id: RebaseStep['action']; label: string; hint: string }[] = [
  { id: 'pick', label: 'Keep', hint: 'Keep the commit as it is' },
  { id: 'reword', label: 'Reword', hint: 'Keep it with a new message' },
  { id: 'squash', label: 'Squash', hint: 'Join into the commit above, keep both messages' },
  { id: 'fixup', label: 'Fixup', hint: 'Join into the commit above, drop this message' },
  { id: 'drop', label: 'Drop', hint: 'Remove the commit and its changes' },
]

export function RebaseDialog({
  repo,
  commits,
  base,
  pushed,
  desk,
  onClose,
}: {
  repo: RepoSummary
  /** Newest first, as in the log. */
  commits: Commit[]
  base: string | null
  pushed: boolean
  desk: Desk
  onClose: () => void
}) {
  const plan = useRebasePlan(commits)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)

  const run = async () => {
    setBusy(true)
    const steps = plan.rows.map(({ hash, action, message }) => ({ hash, action, message }))
    const ok = await desk.rewrite(repo.id, () => api.rebase(repo.id, base, steps), 'History rewritten')
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h2 className="flex items-center gap-2 text-[16px] font-semibold">
          <History size={18} /> Rewrite the last {commits.length} {commits.length === 1 ? 'commit' : 'commits'}
        </h2>
        <p className="mt-1 text-[13px] text-ink2">
          Oldest at the top. Drag to reorder; squash and fixup join a commit into the one above it.
        </p>
        {pushed && (
          <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">
            Some of these commits are already pushed: after rewriting, the branch needs a force push (in a terminal: git
            push --force-with-lease).
          </p>
        )}
        <ol className="thin-scroll mt-4 min-h-0 flex-1 space-y-1 overflow-y-auto">
          {plan.rows.map((r, i) => (
            <li
              key={r.hash}
              draggable
              onDragStart={() => setDrag(i)}
              onDragOver={(e) => {
                e.preventDefault()
                if (drag !== null && drag !== i) {
                  plan.move(drag, i)
                  setDrag(i)
                }
              }}
              onDragEnd={() => setDrag(null)}
              className={cx(
                'rounded-lg border px-2 py-1.5',
                drag === i ? 'border-acc bg-acc-soft' : 'border-line',
                r.action === 'drop' && 'opacity-50',
              )}
            >
              <div className="flex items-center gap-2">
                <GripVertical size={14} className="shrink-0 cursor-grab text-ink3" />
                <select
                  value={r.action}
                  onChange={(e) =>
                    plan.set(i, {
                      action: e.target.value as RebaseStep['action'],
                      message: e.target.value === 'reword' ? (r.message ?? r.subject) : r.message,
                    })
                  }
                  title={ACTIONS.find((a) => a.id === r.action)?.hint}
                  className="h-7 rounded-md border border-line2 bg-surface px-1.5 text-[12px] outline-none focus:border-acc"
                >
                  {ACTIONS.map((a) => (
                    <option key={a.id} value={a.id} title={a.hint}>
                      {a.label}
                    </option>
                  ))}
                </select>
                <span className="font-mono text-[12px] text-acc">{short(r.hash)}</span>
                <span className={cx('min-w-0 flex-1 truncate text-[13px]', r.action === 'drop' && 'line-through')}>
                  {r.subject}
                </span>
                <button
                  className="rounded p-1 text-ink3 hover:bg-sunken hover:text-ink disabled:opacity-30"
                  disabled={i === 0}
                  onClick={() => plan.move(i, i - 1)}
                  title="Move up"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  className="rounded p-1 text-ink3 hover:bg-sunken hover:text-ink disabled:opacity-30"
                  disabled={i === plan.rows.length - 1}
                  onClick={() => plan.move(i, i + 1)}
                  title="Move down"
                >
                  <ArrowDown size={13} />
                </button>
              </div>
              {r.action === 'reword' && (
                <textarea
                  autoFocus
                  value={r.message ?? ''}
                  onChange={(e) => plan.set(i, { message: e.target.value })}
                  rows={2}
                  className="mt-1.5 w-full rounded-md border border-line2 bg-surface px-2.5 py-1.5 font-mono text-[12px] outline-none focus:border-acc"
                />
              )}
            </li>
          ))}
        </ol>
        <div className="mt-4 flex items-center justify-end gap-2">
          <span className="mr-auto text-[12px] text-del">{plan.problem}</span>
          <Button kind="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button kind="primary" disabled={!!plan.problem || !plan.changed || busy} onClick={() => void run()}>
            {busy && <Loader2 size={14} className="animate-spin" />} Rewrite history
          </Button>
        </div>
      </div>
    </div>
  )
}
