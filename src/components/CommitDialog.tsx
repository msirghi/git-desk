// Commit from the review: pick the files (all, or only the ones you marked viewed),
// write the message, optionally push. Only the picked files go into the commit.
import { useState } from 'react'
import { Check, GitCommitHorizontal, Loader2 } from 'lucide-react'
import type { FileChange, RepoSummary } from '../../shared/types.ts'
import { api } from '../lib/api'
import { cx } from '../lib/format'
import { Button, FileIcon } from '../ui'

export function CommitDialog({
  repo,
  files,
  onClose,
  onDone,
  onError,
}: {
  repo: RepoSummary
  files: FileChange[]
  onClose: () => void
  onDone: (hash: string, pushed: boolean) => void
  onError: (message: string) => void
}) {
  const committable = files.filter((f) => !f.directory)
  const viewed = committable.filter((f) => f.reviewed)
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set((viewed.length ? viewed : committable).map((f) => f.path)),
  )
  const [message, setMessage] = useState('')
  const [push, setPush] = useState(false)
  const [busy, setBusy] = useState(false)

  const toggle = (path: string) =>
    setPicked((s) => {
      const next = new Set(s)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  const submit = async () => {
    if (!message.trim() || !picked.size || busy) return
    setBusy(true)
    try {
      const { hash } = await api.commitFiles(repo.id, message, [...picked], push)
      onDone(hash, push)
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h2 className="flex items-center gap-2 text-[16px] font-semibold">
          <GitCommitHorizontal size={18} /> Commit to <span className="font-mono text-[14px]">{repo.branch}</span>
        </h2>

        <textarea
          autoFocus
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit()
          }}
          rows={3}
          placeholder="Commit message — first line is the title"
          className="mt-4 w-full rounded-md border border-line2 bg-surface px-3 py-2 text-[14px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
        />

        <div className="mt-4 flex items-center justify-between text-[13px]">
          <span className="text-ink2">
            {picked.size} of {committable.length} files
          </span>
          <span className="flex gap-3">
            <button
              className="text-acc hover:underline"
              onClick={() => setPicked(new Set(committable.map((f) => f.path)))}
            >
              All
            </button>
            {viewed.length > 0 && (
              <button
                className="text-acc hover:underline"
                onClick={() => setPicked(new Set(viewed.map((f) => f.path)))}
              >
                Only viewed ({viewed.length})
              </button>
            )}
            <button className="text-acc hover:underline" onClick={() => setPicked(new Set())}>
              None
            </button>
          </span>
        </div>
        <ul className="thin-scroll mt-2 min-h-0 flex-1 overflow-y-auto rounded-lg border border-line">
          {committable.map((f) => (
            <li key={f.path}>
              <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-[13px] hover:bg-sunken">
                <span
                  className={cx(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                    picked.has(f.path) ? 'border-acc bg-acc text-white' : 'border-line2',
                  )}
                >
                  {picked.has(f.path) && <Check size={11} strokeWidth={3} />}
                </span>
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={picked.has(f.path)}
                  onChange={() => toggle(f.path)}
                />
                <FileIcon status={f.status} />
                <span className="min-w-0 flex-1 truncate font-mono text-[12px]" title={f.path}>
                  {f.path}
                </span>
                {f.reviewed && <span className="text-[11px] text-add">viewed</span>}
              </label>
            </li>
          ))}
        </ul>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-[13px] text-ink2">
          <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} className="accent-acc" />
          Push after committing
        </label>

        <div className="mt-4 flex items-center justify-end gap-2">
          <span className="mr-auto text-[11px] text-ink3">⌘↵ to commit</span>
          <Button kind="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button kind="primary" disabled={!message.trim() || !picked.size || busy} onClick={() => void submit()}>
            {busy && <Loader2 size={14} className="animate-spin" />}
            {push ? 'Commit & push' : 'Commit'}
          </Button>
        </div>
      </div>
    </div>
  )
}
