// Merged branches in every repository at once: tick the repositories, delete them all.
// Only local branches already merged into their base (git branch -d): no work is lost.
import { useEffect, useState } from 'react'
import { Brush, Loader2, Trash2 } from 'lucide-react'
import type { CleanupRepo } from '../../shared/types.ts'
import { api } from '../lib/api'
import { errorText, notify } from '../lib/notify'
import type { Desk } from '../useDesk'
import { Button } from '../ui'
import { Dialog } from './Dialog'

export function CleanupButton({ desk }: { desk: Desk }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button kind="ghost" onClick={() => setOpen(true)} title="Delete merged branches in every repository">
        <Brush size={14} /> Clean up
      </Button>
      {open && <CleanupDialog desk={desk} onClose={() => setOpen(false)} />}
    </>
  )
}

function CleanupDialog({ desk, onClose }: { desk: Desk; onClose: () => void }) {
  const [list, setList] = useState<CleanupRepo[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api.cleanup().then(
      (l) => {
        setList(l)
        setPicked(new Set(l.map((r) => r.repoId)))
      },
      (e) => notify(errorText(e), 'error'),
    )
  }, [])
  const count = (list ?? []).filter((r) => picked.has(r.repoId)).reduce((n, r) => n + r.merged.length, 0)
  const run = async () => {
    setBusy(true)
    try {
      const { deleted } = await api.runCleanup([...picked])
      const n = Object.values(deleted).reduce((a, l) => a + l.length, 0)
      notify(`Deleted ${n} merged ${n === 1 ? 'branch' : 'branches'}`)
      desk.bump()
      onClose()
    } catch (e) {
      notify(errorText(e), 'error')
      setBusy(false)
    }
  }
  return (
    <Dialog
      label="Clean up merged branches"
      onClose={onClose}
      className="flex max-h-[80vh] w-full max-w-xl flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <h2 className="text-[16px] font-semibold">Clean up merged branches</h2>
      <p className="mt-1 text-[13px] text-ink2">
        Local branches already merged into their base. Their commits are in the base, so nothing is lost.
      </p>
      {!list ? (
        <div className="mt-4 flex items-center gap-2 text-ink2">
          <Loader2 size={15} className="animate-spin" /> Looking in every repository…
        </div>
      ) : !list.length ? (
        <p className="mt-4 text-[13px]">Nothing to clean up: no merged branches anywhere.</p>
      ) : (
        <ul className="thin-scroll mt-4 min-h-0 flex-1 divide-y divide-line overflow-y-auto rounded-lg border border-line">
          {list.map((r) => (
            <li key={r.repoId} className="px-3 py-2">
              <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  className="accent-acc"
                  checked={picked.has(r.repoId)}
                  onChange={(e) => {
                    const next = new Set(picked)
                    if (e.target.checked) next.add(r.repoId)
                    else next.delete(r.repoId)
                    setPicked(next)
                  }}
                />
                <span className="font-medium">{r.name}</span>
                <span className="text-ink3">
                  {r.merged.length} {r.merged.length === 1 ? 'branch' : 'branches'}
                </span>
              </label>
              <div className="mt-0.5 truncate pl-6 font-mono text-[11px] text-ink3" title={r.merged.join(', ')}>
                {r.merged.join(' · ')}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!count || busy} onClick={() => void run()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete {count}{' '}
          {count === 1 ? 'branch' : 'branches'}
        </Button>
      </div>
    </Dialog>
  )
}
