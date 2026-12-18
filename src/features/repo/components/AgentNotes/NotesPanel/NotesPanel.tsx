// The list of notes for the agent, with Copy.
import { Dialog } from '../../../../../ui/Dialog'
import { ClipboardCopy, FileText, ListPlus, Trash2, X } from 'lucide-react'
import { addTodo } from '../../../../todos'
import { errorText, notify } from '../../../../../lib/notify'
import type { RepoSummary } from '../../../../../../shared/types/index.ts'
import { notesText, type Note } from '../../../../../lib/notes'
import { Button } from '../../../../../ui'

export function NotesPanel({
  repo,
  notes,
  onRemove,
  onClear,
  onCopy,
  onSave,
  onClose,
}: {
  repo: RepoSummary
  notes: Note[]
  onRemove: (n: Note) => void
  onClear: () => void
  onCopy: () => void
  onSave: () => void
  onClose: () => void
}) {
  return (
    <Dialog
      label="Notes for the agent"
      onClose={onClose}
      className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[16px] font-semibold">Notes for the agent</h2>
        <button onClick={onClose} className="rounded-md p-1 text-ink3 hover:bg-sunken hover:text-ink" title="Close">
          <X size={16} />
        </button>
      </div>
      <p className="mt-1 text-[13px] text-ink2">
        Click a line number in the diff to add a note. Copy them all and paste to the agent; it gets the file, line and
        code of each.
      </p>
      {notes.length === 0 ? (
        <p className="mt-6 mb-2 text-center text-[13px] text-ink3">No notes yet.</p>
      ) : (
        <>
          <ul className="thin-scroll mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto">
            {notes.map((n, i) => (
              <li key={i} className="rounded-lg border border-line px-3 py-2 text-[13px]">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink2">
                    {n.path}:{n.line}
                  </span>
                  <button
                    onClick={() =>
                      void addTodo(n.text, { repoId: repo.id, repoName: repo.name, path: n.path, line: n.line }).then(
                        () => notify('Added to your to-dos on the start page'),
                        (e) => notify(errorText(e), 'error'),
                      )
                    }
                    className="text-ink3 hover:text-acc"
                    title="Keep it as a to-do on the start page, for later or for a Jira issue"
                  >
                    <ListPlus size={13} />
                  </button>
                  <button onClick={() => onRemove(n)} className="text-ink3 hover:text-del" title="Remove">
                    <Trash2 size={13} />
                  </button>
                </div>
                <code className="mt-1 block truncate font-mono text-[12px] text-ink3">{n.code.trim()}</code>
                <div className="mt-1 whitespace-pre-wrap">{n.text}</div>
              </li>
            ))}
          </ul>
          <details className="mt-3 text-[12px] text-ink3">
            <summary className="cursor-pointer">What gets copied</summary>
            <pre className="thin-scroll mt-2 max-h-48 overflow-auto rounded-lg bg-sunken p-3 whitespace-pre-wrap">
              {notesText(repo, notes)}
            </pre>
          </details>
        </>
      )}
      <div className="mt-4 flex items-center justify-end gap-2">
        {notes.length > 0 && (
          <Button kind="ghost" className="mr-auto" onClick={onClear}>
            Clear all
          </Button>
        )}
        <Button
          kind="secondary"
          disabled={!notes.length}
          onClick={onSave}
          title="Writes REVIEW_NOTES.md at the top of the repository (git ignores it) and copies a short prompt that points the agent to it"
        >
          <FileText size={14} /> Save as REVIEW_NOTES.md
        </Button>
        <Button kind="primary" disabled={!notes.length} onClick={onCopy}>
          <ClipboardCopy size={14} /> Copy for the agent
        </Button>
      </div>
    </Dialog>
  )
}
