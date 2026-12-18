// Commit from the review: pick the files (all, or only the ones you marked viewed) or
// only some hunks of a file, write the message, optionally amend the last commit or push.
// Only what you picked goes into the commit.
import { TypeChips } from './TypeChips'
import { Dialog } from '../../../../ui/Dialog'
import { GitCommitHorizontal, Loader2 } from 'lucide-react'
import type { FileChange, RepoSummary } from '../../../../../shared/types/index.ts'
import { Button } from '../../../../ui'
import { FileRow } from './FileRow'
import { UndoCommit } from '../UndoCommit'
import { useCommitForm } from './useCommitForm'
import { ChecksLine } from '../Checks'
import { keys } from '../../../../lib/keyLabel'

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
  const f = useCommitForm(repo, files, onDone, onError)
  const link = 'text-acc hover:underline'
  return (
    <Dialog
      label="Commit"
      onClose={onClose}
      className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <h2 className="flex items-center gap-2 text-[16px] font-semibold">
        <GitCommitHorizontal size={18} /> {f.amend ? 'Amend the last commit on' : 'Commit to'}{' '}
        <span className="font-mono text-[14px]">{repo.branch}</span>
      </h2>

      <textarea
        autoFocus
        value={f.message}
        onChange={(e) => f.setMessage(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void f.submit()
        }}
        rows={3}
        aria-label="Commit message"
        aria-describedby={f.problem ? 'commit-problem' : undefined}
        placeholder={f.guess ? `${f.guess}: what changed` : 'Commit message — first line is the title'}
        className="mt-4 w-full rounded-md border border-line2 bg-surface px-3 py-2 text-[14px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
      />
      {f.style?.conventional && (
        <TypeChips style={f.style} guess={f.guess} message={f.message} scope={f.scopeKey} onChange={f.setMessage} />
      )}
      {f.problem && (
        <p id="commit-problem" className="mt-1.5 text-[12px] text-warn">
          {f.problem}
        </p>
      )}
      {f.keyMissing && (
        <p className="mt-1.5 flex items-center gap-2 text-[12px] text-warn">
          The message doesn't mention {f.issueKey}, the issue of this branch ·
          <button className={link} onClick={f.addKey}>
            Add it
          </button>
        </p>
      )}

      <div className="mt-4 flex items-center justify-between text-[13px]">
        <span className="text-ink2">
          {f.picked.size} of {f.committable.length} files
        </span>
        <span className="flex gap-3">
          <button className={link} onClick={() => f.setPicked(new Set(f.committable.map((x) => x.path)))}>
            All
          </button>
          {f.viewed.length > 0 && (
            <button className={link} onClick={() => f.setPicked(new Set(f.viewed.map((x) => x.path)))}>
              Only viewed ({f.viewed.length})
            </button>
          )}
          <button className={link} onClick={() => f.setPicked(new Set())}>
            None
          </button>
        </span>
      </div>
      <ul className="thin-scroll mt-2 min-h-0 flex-1 overflow-y-auto rounded-lg border border-line py-1">
        {f.committable.map((x) => (
          <FileRow
            key={x.path}
            file={x}
            picked={f.picked.has(x.path)}
            skipped={f.skipped[x.path] ?? []}
            onToggle={() => f.togglePath(x.path)}
            onToggleHunk={(h) => f.toggleHunk(x, h)}
          />
        ))}
      </ul>
      <p className="mt-1.5 text-[11px] text-ink3">Open a file with ▸ to commit only some of its hunks.</p>

      <div className="mt-3 space-y-1.5 text-[13px] text-ink2">
        {f.last && !f.last.merge && (
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={f.amend}
              onChange={(e) => f.setAmend(e.target.checked)}
              className="accent-acc"
            />
            Amend the last commit <span className="truncate text-ink3">“{f.last.message.split('\n')[0]}”</span>
          </label>
        )}
        {f.amend && f.last?.pushed && (
          <p className="rounded-lg bg-warn-soft px-3 py-1.5 text-[12px] text-warn">
            That commit is already pushed: after amending, the push has to be forced.
          </p>
        )}
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={f.push}
            onChange={(e) => f.setPush(e.target.checked)}
            className="accent-acc"
          />
          Push after committing
        </label>
      </div>
      <div className="mt-3">
        <ChecksLine repoId={repo.id} />
      </div>

      <div className="mt-4 flex items-center justify-end gap-2">
        <span className="mr-auto flex items-center gap-3">
          {f.last && !f.last.root && !f.last.merge && (
            <UndoCommit repo={repo} pushed={f.last.pushed} onDone={onClose} />
          )}
          <span className="text-[11px] text-ink3">{keys('⌘↵ to commit')}</span>
        </span>
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!f.canSubmit} onClick={() => void f.submit()}>
          {f.busy && <Loader2 size={14} className="animate-spin" />}
          {f.amend ? 'Amend' : 'Commit'}
          {f.push && ' & push'}
        </Button>
      </div>
    </Dialog>
  )
}
