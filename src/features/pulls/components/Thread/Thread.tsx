// A review thread on a line: its comments, a reply box, and Resolve. A resolved thread
// is folded to one line.
import { useState } from 'react'
import { Check, ChevronRight, Loader2 } from 'lucide-react'
import type { PullComment } from '../../../../../shared/types/index.ts'
import { api, type PullKey } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'
import { ago } from '../../../../lib/time'
import { Button } from '../../../../ui'
import { CommentBody } from '../CommentBody'
import { keys } from '../../../../lib/keyLabel'

export function Thread({
  pr,
  comments,
  canAct,
  onChange,
  onApply,
}: {
  pr: PullKey
  comments: PullComment[]
  canAct: boolean
  onChange: () => void
  /** Present when the PR branch is checked out here: apply a suggestion to the files. */
  onApply?: (c: PullComment, text: string) => void
}) {
  const root = comments[0]
  const [open, setOpen] = useState(!root.resolved)
  const [replying, setReplying] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const act = async (p: Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await p
      notify(done)
      onChange()
      return true
    } catch (e) {
      notify(errorText(e), 'error')
      return false
    } finally {
      setBusy(false)
    }
  }
  const reply = async () => {
    if (!text.trim()) return
    if (await act(api.reply(pr, root.id, text.trim()), 'Reply posted')) {
      setText('')
      setReplying(false)
    }
  }

  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-left text-[12px] text-ink3 hover:text-ink2"
      >
        <ChevronRight size={13} /> <Check size={13} className="text-add" /> Resolved · {root.author}:{' '}
        {root.body.split('\n')[0]}
        <span className="ml-auto">{comments.length > 1 && `${comments.length} comments`}</span>
      </button>
    )

  return (
    <div className="rounded-lg border border-line bg-surface">
      {comments.map((c) => (
        <div key={c.id} className="border-b border-line px-3 py-2 last:border-b-0">
          <div className="text-[12px] text-ink3">
            <span className="font-medium text-ink">{c.author}</span> · {ago(c.createdAt)}
          </div>
          <div className="mt-1">
            <CommentBody body={c.body} onApply={onApply && c.side === 'RIGHT' ? (t) => onApply(c, t) : undefined} />
          </div>
        </div>
      ))}
      {canAct && (
        <div className="border-t border-line bg-sunken/50 px-3 py-2">
          {replying ? (
            <>
              <textarea
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void reply()
                  if (e.key === 'Escape') setReplying(false)
                }}
                rows={2}
                placeholder="Reply — posted right away"
                className="w-full rounded-md border border-line2 bg-surface px-2.5 py-2 outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
              />
              <div className="mt-1.5 flex items-center gap-2">
                <Button
                  kind="primary"
                  className="h-7 px-2.5 text-[12px]"
                  disabled={!text.trim() || busy}
                  onClick={() => void reply()}
                >
                  {busy && <Loader2 size={13} className="animate-spin" />} Reply
                </Button>
                <Button kind="ghost" className="h-7 px-2.5 text-[12px]" onClick={() => setReplying(false)}>
                  Cancel
                </Button>
                <span className="text-[11px] text-ink3">{keys('⌘↵ to post')}</span>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3 text-[12px]">
              <button onClick={() => setReplying(true)} className="text-acc hover:underline">
                Reply
              </button>
              {root.threadId && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void act(
                      api.resolveThread(pr, root.threadId!, !root.resolved),
                      root.resolved ? 'Thread reopened' : 'Thread resolved',
                    ).then((ok) => ok && !root.resolved && setOpen(false))
                  }
                  className="text-ink2 hover:text-ink"
                >
                  {root.resolved ? 'Unresolve' : 'Resolve'}
                </button>
              )}
              {busy && <Loader2 size={12} className="animate-spin text-ink3" />}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
