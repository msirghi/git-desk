// Put changes aside: a message, all files or some of them, new files included or not.
import { useState } from 'react'
import { Archive, Loader2 } from 'lucide-react'
import type { FileChange, RepoSummary } from '../../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../../lib/api'
import { Button, FileIcon } from '../../../../../ui'
import { useDeskContext } from '../../../../../app/DeskContext'

export function NewStash({ repo, onDone }: { repo: RepoSummary; onDone: () => void }) {
  const desk = useDeskContext()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [message, setMessage] = useState('')
  const [untracked, setUntracked] = useState(true)
  const [busy, setBusy] = useState(false)

  // every changed file starts picked
  const { data: files } = useApi(
    () =>
      api
        .changes(repo.id)
        .then((f) => (setPicked(new Set(f.map((x) => x.path))), f))
        .catch((): FileChange[] => []),
    [repo.id],
  )

  if (!files)
    return (
      <p className="mt-3 flex items-center gap-2 text-[13px] text-ink2">
        <Loader2 size={14} className="animate-spin" /> Reading changes…
      </p>
    )
  if (!files.length) return <p className="mt-3 text-[13px] text-ink2">There are no changes to stash.</p>

  const all = picked.size === files.length
  const hasNew = files.some((f) => f.status === 'added' && picked.has(f.path))
  const save = async () => {
    setBusy(true)
    const ok = await desk.rewrite(
      repo.id,
      () => api.stashCreate(repo.id, { message, untracked, paths: all ? [] : [...picked] }),
      'Changes stashed',
    )
    setBusy(false)
    if (ok) onDone()
  }
  const toggle = (p: string) =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(p)) n.delete(p)
      else n.add(p)
      return n
    })

  return (
    <div className="mt-3 rounded-xl border border-line2 bg-surface p-4">
      <input
        autoFocus
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && picked.size && void save()}
        placeholder="What is this? (optional)"
        className="h-9 w-full rounded-md border border-line2 bg-surface px-3 text-[13px] outline-none focus:border-acc"
      />
      <ul className="thin-scroll mt-3 max-h-64 space-y-0.5 overflow-y-auto">
        {files.map((f) => (
          <li key={f.path}>
            <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-sunken">
              <input
                type="checkbox"
                className="accent-acc"
                checked={picked.has(f.path)}
                onChange={() => toggle(f.path)}
              />
              <FileIcon status={f.status} />
              <span className="truncate font-mono text-[12px]">{f.path}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink2">
          <input
            type="checkbox"
            className="accent-acc"
            checked={untracked}
            onChange={(e) => setUntracked(e.target.checked)}
          />
          Include new files
        </label>
        {!untracked && hasNew && <span className="text-[12px] text-warn">New files stay where they are.</span>}
        <span className="flex-1" />
        <Button kind="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!picked.size || busy} onClick={() => void save()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />}
          Stash {all ? 'all changes' : `${picked.size} ${picked.size === 1 ? 'file' : 'files'}`}
        </Button>
      </div>
    </div>
  )
}
