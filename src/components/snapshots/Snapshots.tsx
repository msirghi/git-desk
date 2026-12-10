// Snapshots of the changed files, taken every few minutes (Settings) or by hand. Pick one to
// see what changed since, and put any file back the way it was then.
import { useCallback, useEffect, useState } from 'react'
import { Camera, Clock, Loader2, RotateCcw } from 'lucide-react'
import type { FileChange, RepoSummary, Snapshot } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { cx } from '../../lib/format'
import { errorText, notify } from '../../lib/notify'
import { ago } from '../../lib/time'
import { useListNav } from '../../lib/useListNav'
import { Button, Confirm, DiffView, FileIcon, LineStats } from '../../ui'
import { Dialog } from '../Dialog'

export function SnapshotsButton({ repo }: { repo: RepoSummary }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Snapshots: earlier copies of your changed files. Put a file back the way it was a few minutes ago"
        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink2 hover:bg-sunken hover:text-ink"
      >
        <Clock size={13} /> <span className="hidden md:inline">Snapshots</span>
      </button>
      {open && <SnapshotsDialog repo={repo} onClose={() => setOpen(false)} />}
    </>
  )
}

function SnapshotsDialog({ repo, onClose }: { repo: RepoSummary; onClose: () => void }) {
  const [list, setList] = useState<Snapshot[] | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const nav = useListNav()

  const load = useCallback(() => api.snapshots(repo.id).then(setList, (e) => notify(errorText(e), 'error')), [repo.id])
  useEffect(() => void load(), [load])
  useEffect(() => {
    if (!picked) return
    api.snapshotDiff(repo.id, picked).then(setFiles, (e) => notify(errorText(e), 'error'))
  }, [repo.id, picked])

  const take = async () => {
    try {
      const { snapshot } = await api.takeSnapshot(repo.id)
      notify(snapshot ? 'Snapshot taken' : 'Nothing new since the last snapshot')
      await load()
    } catch (e) {
      notify(errorText(e), 'error')
    }
  }
  const restore = async (path: string) => {
    if (!picked) return
    try {
      await api.restoreFromSnapshot(repo.id, picked, path)
      notify(`${path.split('/').pop()} is back as it was`)
      await load()
      setFiles((f) => f?.filter((x) => x.path !== path) ?? null)
    } catch (e) {
      notify(errorText(e), 'error')
    }
  }

  return (
    <Dialog
      label="Snapshots"
      onClose={onClose}
      className="flex h-[86vh] w-full max-w-6xl flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <h2 className="flex-1 text-[16px] font-semibold">Snapshots of {repo.name}</h2>
        <Button kind="secondary" onClick={() => void take()}>
          <Camera size={14} /> Take one now
        </Button>
        <Button kind="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="mt-1 text-[13px] text-ink2">
        Copies of your uncommitted files, kept outside every branch. Turn on automatic ones in Settings.
      </p>
      <div ref={nav} className="mt-4 grid min-h-0 flex-1 grid-cols-[14rem_1fr] gap-4">
        <ul aria-label="Snapshots" className="thin-scroll min-h-0 overflow-y-auto rounded-lg border border-line py-1">
          {!list && (
            <li className="p-3 text-ink2">
              <Loader2 size={14} className="animate-spin" />
            </li>
          )}
          {list?.length === 0 && <li className="p-3 text-[13px] text-ink2">No snapshots yet.</li>}
          {list?.map((s) => (
            <li key={s.hash}>
              <button
                data-nav
                onClick={() => {
                  setFiles(null)
                  setPicked(s.hash)
                }}
                aria-current={picked === s.hash}
                className={cx(
                  'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] hover:bg-sunken',
                  picked === s.hash && 'bg-acc-soft text-acc',
                )}
              >
                <span title={new Date(s.at).toLocaleString()}>{ago(s.at)}</span>
                <span className="text-[12px] text-ink3">
                  {s.files} {s.files === 1 ? 'file' : 'files'}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="thin-scroll min-h-0 overflow-y-auto">
          {!picked && <p className="p-3 text-[13px] text-ink2">Pick a snapshot to see what changed since.</p>}
          {picked && !files && <Loader2 size={14} className="m-3 animate-spin text-ink3" />}
          {files?.length === 0 && <p className="p-3 text-[13px] text-ink2">The files are the same as then.</p>}
          {files && files.length > 0 && (
            <>
              <p className="mb-2 text-[12px] text-ink3">Changed since then (red is how it was, green is now):</p>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {files.map((f) => (
                  <li key={f.path}>
                    <div className="flex items-center gap-2 px-3 py-1.5">
                      <button
                        data-nav
                        aria-expanded={shown === f.path}
                        onClick={() => setShown(shown === f.path ? null : f.path)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13px]"
                      >
                        <FileIcon status={f.status} />
                        <span className="truncate font-mono text-[12px]">{f.path}</span>
                        <LineStats file={f} />
                      </button>
                      <Confirm
                        question={`Put ${f.path.split('/').pop()} back?`}
                        confirm="Restore"
                        label={`Restore ${f.path}`}
                        onConfirm={() => void restore(f.path)}
                      >
                        <RotateCcw size={13} /> Restore
                      </Confirm>
                    </div>
                    {shown === f.path && <DiffView file={f} />}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </Dialog>
  )
}
