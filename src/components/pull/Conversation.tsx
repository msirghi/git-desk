// The parts of a pull request that are not on a line: its description (editable), the
// conversation, and its state (draft, ready, closed).
import { useCallback, useEffect, useState } from 'react'
import { CircleSlash, FileEdit, Loader2, MessageSquare, RotateCcw, Send, Undo2 } from 'lucide-react'
import type { ConversationComment, PullDetail } from '../../../shared/types.ts'
import { api, type PullKey } from '../../lib/api'
import { cx } from '../../lib/format'
import { errorText, notify } from '../../lib/notify'
import { ago } from '../../lib/time'
import { Button, Confirm } from '../../ui'
import { CommentBody } from './CommentBody'
import { Markdown } from '../markdown/Markdown'
import { keys } from '../../lib/keyLabel'

const box =
  'w-full rounded-md border border-line2 bg-surface px-3 py-2 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'

export function Description({ pr, detail, onChange }: { pr: PullKey; detail: PullDetail; onChange: () => void }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(detail.title)
  const [body, setBody] = useState(detail.body)
  const [busy, setBusy] = useState(false)
  const text = detail.body
  const long = text.split('\n').length > 8 || text.length > 600
  const save = async () => {
    setBusy(true)
    try {
      await api.describe(pr, title, body)
      notify('Description saved on GitHub')
      setEditing(false)
      onChange()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  if (editing)
    return (
      <div className="mt-5 space-y-2 rounded-xl border border-line bg-surface px-4 py-3">
        <input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} className={box} />
        <textarea
          autoFocus
          aria-label="Description"
          value={body}
          rows={10}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void save()
            if (e.key === 'Escape') setEditing(false)
          }}
          className={cx(box, 'font-mono text-[12px]')}
        />
        <div className="flex justify-end gap-2">
          <Button kind="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button kind="primary" disabled={busy || !title.trim()} onClick={() => void save()}>
            {busy && <Loader2 size={14} className="animate-spin" />} Save on GitHub
          </Button>
        </div>
      </div>
    )
  return (
    <div className="mt-5 rounded-xl border border-line bg-surface px-4 py-3">
      {text.trim() ? (
        <div className={cx('relative', !open && long && 'max-h-44 overflow-hidden')}>
          <Markdown text={text} className="text-ink2" />
          {!open && long && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface" />
          )}
        </div>
      ) : (
        <p className="text-[13px] text-ink3">No description.</p>
      )}
      <div className="mt-1 flex gap-3">
        {long && (
          <button onClick={() => setOpen(!open)} className="text-[12px] text-acc hover:underline">
            {open ? 'Show less' : 'Show all'}
          </button>
        )}
        {detail.state === 'open' && (
          <button
            onClick={() => {
              setTitle(detail.title)
              setBody(detail.body)
              setEditing(true)
            }}
            className="inline-flex items-center gap-1 text-[12px] text-acc hover:underline"
          >
            <FileEdit size={12} /> Edit title and description
          </button>
        )}
      </div>
    </div>
  )
}

export function Conversation({ pr, open }: { pr: PullKey; open: boolean }) {
  const [list, setList] = useState<ConversationComment[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api.conversation(pr).then(setList, () => setList([])), [pr])
  useEffect(() => void load(), [load])
  const post = async () => {
    if (!text.trim() || busy) return
    setBusy(true)
    try {
      await api.addComment(pr, text)
      setText('')
      notify('Comment posted')
      await load()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="mt-4 rounded-xl border border-line bg-surface" open={!!list?.length}>
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-2.5 text-[13px]">
        <MessageSquare size={14} className="text-ink3" />
        <span className="font-medium">Conversation</span>
        <span className="text-ink2">{list ? `${list.length} ${list.length === 1 ? 'comment' : 'comments'}` : '…'}</span>
      </summary>
      <ul className="divide-y divide-line border-t border-line">
        {list?.map((c) => (
          <li key={c.id} className="px-4 py-2.5">
            <div className="text-[12px] text-ink3">
              <span className="font-medium text-ink2">{c.author}</span> · {ago(c.createdAt)}
            </div>
            <div className="mt-1 text-[13px]">
              <CommentBody body={c.body} />
            </div>
          </li>
        ))}
      </ul>
      {open && (
        <div className="border-t border-line px-4 py-3">
          <textarea
            aria-label="New comment"
            value={text}
            rows={3}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && void post()}
            placeholder={keys('Comment on the whole pull request (⌘↵ to post)')}
            className={box}
          />
          <div className="mt-2 flex justify-end">
            <Button kind="secondary" disabled={!text.trim() || busy} onClick={() => void post()}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Comment
            </Button>
          </div>
        </div>
      )}
    </details>
  )
}

/** Draft → ready, back to draft, close, reopen. */
export function StateButtons({ pr, detail, onChange }: { pr: PullKey; detail: PullDetail; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  const go = async (to: 'ready' | 'draft' | 'close' | 'reopen', done: string) => {
    setBusy(true)
    try {
      await api.pullState(pr, to)
      notify(done)
      onChange()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  if (busy) return <Loader2 size={14} className="animate-spin text-ink3" />
  if (detail.state === 'merged') return null
  if (detail.state === 'closed')
    return (
      <Button kind="ghost" onClick={() => void go('reopen', `Reopened #${pr.number}`)}>
        <RotateCcw size={14} /> Reopen
      </Button>
    )
  return (
    <>
      {detail.draft ? (
        <Button onClick={() => void go('ready', `#${pr.number} is ready for review`)}>
          <Send size={14} /> Ready for review
        </Button>
      ) : (
        <Button kind="ghost" onClick={() => void go('draft', `#${pr.number} is a draft again`)}>
          <Undo2 size={14} /> Back to draft
        </Button>
      )}
      <Confirm
        question={`Close #${pr.number} without merging?`}
        confirm="Close"
        label="Close without merging"
        onConfirm={() => void go('close', `Closed #${pr.number}`)}
      >
        <CircleSlash size={13} /> <span className="hidden lg:inline">Close</span>
      </Confirm>
    </>
  )
}
