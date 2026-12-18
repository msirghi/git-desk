// Merged branches in every repository at once: tick the repositories, delete them all.
// Only local branches already merged into their base (git branch -d): no work is lost.
import { useState } from 'react'
import { Brush, Loader2, Trash2 } from 'lucide-react'
import type { CleanupRepo } from '../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'
import { Button } from '../../../../ui'
import { Dialog } from '../../../../ui/Dialog'
import { useDeskContext } from '../../../../app/DeskContext'

export function CleanupButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        kind="ghost"
        onClick={() => setOpen(true)}
        title="Delete merged branches and finished task folders in every repository"
      >
        <Brush size={14} /> Clean up
      </Button>
      {open && <CleanupDialog onClose={() => setOpen(false)} />}
    </>
  )
}

export function CleanupDialog({ onClose }: { onClose: () => void }) {
  const desk = useDeskContext()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [trees, setTrees] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  // what is merged and what is clean starts picked
  const pick = (l: CleanupRepo[]) => {
    setPicked(new Set(l.filter((r) => r.merged.length).map((r) => r.repoId)))
    setTrees(new Set(l.flatMap((r) => r.worktrees.filter((w) => !w.dirty).map((w) => w.path))))
    return l
  }
  const { data: list } = useApi(() => api.cleanup().then(pick), [], { onError: (m) => notify(m, 'error') })
  const count = (list ?? []).filter((r) => picked.has(r.repoId)).reduce((n, r) => n + r.merged.length, 0)
  const folders = (list ?? []).flatMap((r) => r.worktrees.map((w) => ({ ...w, repoId: r.repoId, repo: r.name })))
  const treeCount = folders.filter((w) => trees.has(w.path)).length
  const run = async () => {
    setBusy(true)
    try {
      const byRepo: Record<string, string[]> = {}
      for (const w of folders) if (trees.has(w.path)) (byRepo[w.repoId] ??= []).push(w.path)
      const { deleted, removed } = await api.runCleanup([...picked], byRepo)
      const n = Object.values(deleted).reduce((a, l) => a + l.length, 0)
      const f = Object.values(removed).reduce((a, l) => a + l.length, 0)
      notify(
        [
          n && `Deleted ${n} merged ${n === 1 ? 'branch' : 'branches'}`,
          f && `Removed ${f} task ${f === 1 ? 'folder' : 'folders'}`,
        ]
          .filter(Boolean)
          .join(' · ') || 'Nothing to clean up',
      )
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
      <h2 className="text-[16px] font-semibold">Clean up</h2>
      <p className="mt-1 text-[13px] text-ink2">
        Finished task folders and local branches already merged into their base, in every repository.
      </p>
      {!list ? (
        <div className="mt-4 flex items-center gap-2 text-ink2">
          <Loader2 size={15} className="animate-spin" /> Looking in every repository…
        </div>
      ) : !list.length ? (
        <p className="mt-4 text-[13px]">Nothing to clean up: no merged branches or finished task folders anywhere.</p>
      ) : (
        <div className="thin-scroll mt-4 min-h-0 flex-1 overflow-y-auto">
          {folders.length > 0 && (
            <>
              <h3 className="mb-1 text-[13px] font-medium">Finished task folders</h3>
              <p className="mb-2 text-[12px] text-ink2">
                Worktrees whose branch is merged, deleted on the remote, or whose Jira issue is done. The folder and its
                branch go away; a folder with uncommitted files is kept.
              </p>
              <ul className="mb-5 divide-y divide-line rounded-lg border border-line">
                {folders.map((w) => (
                  <li key={w.path} className="px-3 py-2">
                    <label
                      className={`flex items-center gap-2 text-[13px] ${w.dirty ? 'opacity-60' : 'cursor-pointer'}`}
                    >
                      <input
                        type="checkbox"
                        className="accent-acc"
                        disabled={!!w.dirty}
                        checked={trees.has(w.path)}
                        onChange={(e) => {
                          const next = new Set(trees)
                          if (e.target.checked) next.add(w.path)
                          else next.delete(w.path)
                          setTrees(next)
                        }}
                      />
                      <span className="min-w-0 truncate font-medium">{w.path.split('/').pop()}</span>
                      <span className="shrink-0 text-[12px] text-ink3">
                        {w.why === 'merged' ? 'merged' : w.why === 'gone' ? 'deleted on the remote' : 'issue done'}
                      </span>
                    </label>
                    <div className="mt-0.5 truncate pl-6 text-[11px] text-ink3">
                      {w.dirty ? (
                        <span className="text-warn">
                          {`${w.dirty} uncommitted ${w.dirty === 1 ? 'file' : 'files'}: kept`}
                        </span>
                      ) : (
                        <span className="font-mono">{w.branch}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {list.some((r) => r.merged.length) && <h3 className="mb-1 text-[13px] font-medium">Merged branches</h3>}
            </>
          )}
          <ul
            className={
              list.some((r) => r.merged.length) ? 'divide-y divide-line rounded-lg border border-line' : 'hidden'
            }
          >
            {list
              .filter((r) => r.merged.length)
              .map((r) => (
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
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={(!count && !treeCount) || busy} onClick={() => void run()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          {[
            treeCount && `Remove ${treeCount} ${treeCount === 1 ? 'folder' : 'folders'}`,
            count && `Delete ${count} ${count === 1 ? 'branch' : 'branches'}`,
          ]
            .filter(Boolean)
            .join(' · ') || 'Clean up'}
        </Button>
      </div>
    </Dialog>
  )
}
