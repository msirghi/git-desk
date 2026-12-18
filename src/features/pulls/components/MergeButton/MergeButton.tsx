// Merge the pull request: pick how (squash, merge commit, rebase), optionally delete the
// branch, confirm.
import type { ReactNode } from 'react'
import { useDialog } from '../../../../lib/useDialog'
import { useState } from 'react'
import { GitMerge, Loader2 } from 'lucide-react'
import { api, type PullKey } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'
import { Button } from '../../../../ui'
import { oneOf, readStored, writeStored } from '../../../../lib/storage'

type Method = 'squash' | 'merge' | 'rebase'
const LABEL: Record<Method, string> = {
  squash: 'Squash and merge',
  merge: 'Create a merge commit',
  rebase: 'Rebase and merge',
}
const KEY = 'git-desk:merge-method'

export function MergeButton({ pr, blocked, onDone }: { pr: PullKey; blocked: string | null; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [method, setMethod] = useState<Method>(() =>
    readStored<Method>(KEY, 'squash', { parse: oneOf(['squash', 'merge', 'rebase']) }),
  )
  const [del, setDel] = useState(true)
  const [busy, setBusy] = useState(false)
  const merge = async () => {
    setBusy(true)
    writeStored(KEY, method)
    try {
      const r = await api.merge(pr, method, del)
      notify(`Merged #${pr.number}`)
      if (r.jira) notify(r.jira)
      setOpen(false)
      onDone()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="relative">
      <Button onClick={() => setOpen(!open)}>
        <GitMerge size={14} /> Merge
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <MergeMenu label={`Merge #${pr.number}`} onClose={() => setOpen(false)}>
            <div className="text-[14px] font-semibold">Merge #{pr.number}</div>
            {blocked && <p className="mt-2 rounded-lg bg-warn-soft px-3 py-1.5 text-[12px] text-warn">{blocked}</p>}
            <div className="mt-3 space-y-1.5 text-[13px]">
              {(Object.keys(LABEL) as Method[]).map((m) => (
                <label key={m} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="merge"
                    checked={method === m}
                    onChange={() => setMethod(m)}
                    className="accent-acc"
                  />
                  {LABEL[m]}
                </label>
              ))}
              <label className="flex cursor-pointer items-center gap-2 pt-2 text-ink2">
                <input
                  type="checkbox"
                  checked={del}
                  onChange={(e) => setDel(e.target.checked)}
                  className="accent-acc"
                />
                Delete the branch after merging
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button kind="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button kind="primary" disabled={busy} onClick={() => void merge()}>
                {busy && <Loader2 size={14} className="animate-spin" />} {LABEL[method]}
              </Button>
            </div>
          </MergeMenu>
        </>
      )}
    </div>
  )
}

/** The merge options, next to the button: the focus goes in, Esc closes. */
function MergeMenu({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useDialog(onClose)
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className="absolute top-10 right-0 z-40 w-80 rounded-xl border border-line bg-surface p-4 shadow-xl outline-none"
    >
      {children}
    </div>
  )
}
