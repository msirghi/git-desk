// "Undo anything": every move of HEAD (commit, amend, rebase, reset, pull, checkout), newest
// first. Going back to one keeps your uncommitted changes; going back is itself in the list.
import { useState } from 'react'
import { History, Loader2, RotateCcw } from 'lucide-react'
import type { ReflogEntry, RepoSummary } from '../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../lib/api'
import { short } from '../../../../lib/format'
import { errorText, notify } from '../../../../lib/notify'
import { ago } from '../../../../lib/time'
import { useListNav } from '../../../../lib/useListNav'
import { Button, Confirm } from '../../../../ui'
import { Dialog } from '../../../../ui/Dialog'
import { useDeskContext } from '../../../../app/DeskContext'

export function UndoButton({ repo }: { repo: RepoSummary }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Undo a commit, amend, rebase, reset or pull"
        className="flex shrink-0 items-center gap-1.5 text-[13px] text-ink2 hover:text-ink"
      >
        <History size={14} /> Undo…
      </button>
      {open && <UndoDialog repo={repo} onClose={() => setOpen(false)} />}
    </>
  )
}

export function UndoDialog({ repo, onClose }: { repo: RepoSummary; onClose: () => void }) {
  const desk = useDeskContext()
  const { data: list } = useApi(() => api.reflog(repo.id), [repo.id], { onError: (m) => notify(m, 'error') })
  const nav = useListNav<HTMLUListElement>()
  const back = async (e: ReflogEntry) => {
    try {
      await api.restore(repo.id, e.hash)
      notify(`${repo.branch} is back at ${short(e.hash)}. Changed your mind? It’s at the top of Undo now.`)
      desk.bumpRepo(repo.id)
      onClose()
    } catch (err) {
      notify(errorText(err), 'error')
    }
  }
  return (
    <Dialog
      label="Undo"
      onClose={onClose}
      className="flex max-h-[86vh] w-full max-w-3xl flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <h2 className="flex-1 text-[16px] font-semibold">Undo</h2>
        <Button kind="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="mt-1 text-[13px] text-ink2">
        Where {repo.branch} has been, newest first. Go back to any point: your uncommitted changes stay.
      </p>
      {!list ? (
        <Loader2 size={16} className="mt-4 animate-spin text-ink3" />
      ) : (
        <ul
          ref={nav}
          aria-label="Earlier points"
          className="thin-scroll mt-4 min-h-0 flex-1 divide-y divide-line overflow-y-auto rounded-lg border border-line"
        >
          {list.map((e, i) => (
            <li
              key={e.ref}
              data-nav
              tabIndex={-1}
              aria-label={`${e.action}: ${e.message}, ${ago(e.date)}`}
              className="flex items-center gap-3 px-3 py-2"
            >
              <span
                className="w-24 shrink-0 text-[12px] text-ink3"
                title={new Date(e.date).toLocaleString()}
                data-tip-info
              >
                {ago(e.date)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px]">
                  <span className="font-medium">{e.action}</span> <span className="text-ink2">{e.message}</span>
                </div>
                <div className="font-mono text-[11px] text-ink3">{short(e.hash)}</div>
              </div>
              {i === 0 ? (
                <span className="text-[12px] text-ink3">now</span>
              ) : (
                <Confirm
                  question="Go back here?"
                  confirm="Go back"
                  label={`Go back to ${short(e.hash)}`}
                  onConfirm={() => void back(e)}
                >
                  <RotateCcw size={13} /> Go back
                </Confirm>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
