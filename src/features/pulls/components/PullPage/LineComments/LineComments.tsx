import { Wand2 } from 'lucide-react'

import { type PullKey } from '../../../../../lib/api'
import { keys } from '../../../../../lib/keyLabel'
import { Button } from '../../../../../ui'

import { CommentBody } from '../../../../../components/pull/CommentBody'
import { Thread } from '../../../../../components/pull/Thread'
import { type commentsOnLine, threadsOf } from '../drafts'
import type { LoadedPullPage } from '../usePullPage'

interface LineCommentsProps {
  pr: PullKey
  content: NonNullable<ReturnType<typeof commentsOnLine>>
  page: LoadedPullPage
}
export function LineComments({ pr, content, page }: LineCommentsProps) {
  const { existing, mineHere, isEditing } = content
  const {
    editing,
    detail,
    load,
    applyHere,
    applySuggestion,
    removeDraft,
    text,
    setText,
    setEditing,
    lineText,
    addDraft,
  } = page
  return (
    <div className="space-y-2">
      {threadsOf(existing).map((t) => (
        <Thread
          key={t[0].id}
          pr={pr}
          comments={t}
          canAct={detail.state === 'open'}
          onChange={load}
          onApply={applyHere ? applySuggestion : undefined}
        />
      ))}
      {mineHere.map((c, i) => (
        <div key={i} className="rounded-lg border border-acc/40 bg-acc-soft px-3 py-2">
          <div className="flex items-center justify-between text-[12px] text-acc">
            <span>Your comment · not posted yet</span>
            <button onClick={() => removeDraft(c)} className="text-ink3 hover:text-del">
              Remove
            </button>
          </div>
          <div className="mt-1">
            <CommentBody body={c.body} />
          </div>
        </div>
      ))}
      {isEditing && (
        <div>
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addDraft()
              if (e.key === 'Escape') setEditing(null)
            }}
            rows={3}
            placeholder="Leave a comment on this line"
            className="w-full rounded-md border border-line2 bg-surface px-2.5 py-2 outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
          />
          <div className="mt-1.5 flex items-center gap-2">
            <Button kind="primary" className="h-7 px-2.5 text-[12px]" onClick={addDraft} disabled={!text.trim()}>
              Add to review
            </Button>
            <Button kind="ghost" className="h-7 px-2.5 text-[12px]" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            {editing?.side === 'RIGHT' && !text.includes('```suggestion') && (
              <Button
                kind="ghost"
                className="h-7 px-2.5 text-[12px]"
                title="Propose new text for this line: the author can apply it with one click"
                onClick={() =>
                  setText((t) => `${t}${t && !t.endsWith('\n') ? '\n' : ''}\`\`\`suggestion\n${lineText}\n\`\`\`\n`)
                }
              >
                <Wand2 size={13} /> Suggest a change
              </Button>
            )}
            <span className="text-[11px] text-ink3">{keys('⌘↵ to add · posted when you submit the review')}</span>
          </div>
        </div>
      )}
    </div>
  )
}
