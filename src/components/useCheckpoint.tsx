// A checkpoint in Changes: remember the files now, then look only at what changed after
// (the agent's next round). The bar gets a switch: all changes / since the checkpoint.
import { useEffect, useState } from 'react'
import { Flag, X } from 'lucide-react'
import type { Checkpoint, FileChange, RepoSummary } from '../../shared/types.ts'
import { api } from '../lib/api'
import { cx } from '../lib/format'
import { errorText, notify } from '../lib/notify'
import { ago } from '../lib/time'

export function useCheckpoint(repo: RepoSummary, tick: number) {
  const [checkpoint, setCp] = useState<Checkpoint | null>(null)
  const [since, setSince] = useState(false)
  const [files, setFiles] = useState<FileChange[] | null>(null)

  useEffect(() => {
    api.checkpoint(repo.id).then(
      (r) => setCp(r.checkpoint),
      () => setCp(null),
    )
  }, [repo.id])
  useEffect(() => {
    if (!since || !checkpoint) return
    let live = true
    api.sinceCheckpoint(repo.id).then(
      (f) => live && setFiles(f),
      (e) => live && notify(errorText(e), 'error'),
    )
    return () => {
      live = false
    }
  }, [repo.id, since, checkpoint, tick])

  const set = () =>
    api
      .setCheckpoint(repo.id)
      .then((r) => {
        setCp(r.checkpoint)
        setFiles([])
        notify('Checkpoint set: “Since” shows only what changes from now on')
      })
      .catch((e) => notify(errorText(e), 'error'))
  const clear = () =>
    api
      .setCheckpoint(repo.id, true)
      .then(() => {
        setCp(null)
        setSince(false)
      })
      .catch((e) => notify(errorText(e), 'error'))

  const active = since && !!checkpoint
  const seg = (on: boolean) =>
    cx('h-6 rounded px-2 text-[12px] whitespace-nowrap', on ? 'bg-acc text-white' : 'text-ink2 hover:text-ink')
  const controls = checkpoint ? (
    <div className="flex items-center gap-0.5 rounded-md border border-line2 p-0.5">
      <button className={seg(!active)} onClick={() => setSince(false)} title="All: every change not yet committed">
        All
      </button>
      <button
        className={seg(active)}
        onClick={() => setSince(true)}
        title={`Since: only what changed after the checkpoint, set ${ago(checkpoint.at)}`}
      >
        Since {ago(checkpoint.at)}
      </button>
      <button
        className="rounded p-1 text-ink3 hover:text-ink"
        onClick={() => void set()}
        title="Move the checkpoint to now: what you see so far counts as reviewed"
      >
        <Flag size={12} />
      </button>
      <button
        className="rounded p-1 text-ink3 hover:text-del"
        onClick={() => void clear()}
        title="Remove the checkpoint and show every change again"
      >
        <X size={12} />
      </button>
    </div>
  ) : (
    <button
      onClick={() => void set()}
      title="Checkpoint: remember the files as they are now. Later, “Since” shows only what changed after it — handy between an agent’s steps"
      aria-label="Set a checkpoint"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
    >
      <Flag size={15} />
    </button>
  )
  return { active, files: active ? files : null, controls, hash: checkpoint?.hash }
}
