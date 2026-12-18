// A checkpoint in Changes: remember the files now, then look only at what changed after
// (the agent's next round). The bar gets a switch: all changes / since the checkpoint.
import { useState } from 'react'
import { Flag, X } from 'lucide-react'
import type { Checkpoint, FileChange, RepoSummary } from '../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../lib/api'
import { cx } from '../../../../lib/format'
import { errorText, notify } from '../../../../lib/notify'
import { ago } from '../../../../lib/time'

export function useCheckpoint(repo: RepoSummary, tick: number) {
  const [since, setSince] = useState(false)
  const saved = useApi(() => api.checkpoint(repo.id).catch(() => ({ checkpoint: null })), [repo.id])
  const checkpoint = saved.data?.checkpoint ?? null
  const setCp = (cp: Checkpoint | null) => saved.setData({ checkpoint: cp })
  const changed = useApi(
    since && checkpoint ? () => api.sinceCheckpoint(repo.id) : null,
    [repo.id, since, checkpoint, tick],
    { onError: (m) => notify(m, 'error') },
  )
  const files: FileChange[] | null = changed.data
  const setFiles = changed.setData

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
