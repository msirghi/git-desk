import { Loader2 } from 'lucide-react'

import type { ReviewDraft } from '../../../../../../shared/types/index.ts'

import { Button } from '../../../../../ui'

import type { Drafts } from '../drafts'

interface SubmitPanelProps {
  drafts: Drafts
  mine: boolean
  busy: string | null
  onBody: (body: string) => void
  onSubmit: (event: ReviewDraft['event']) => void
  onClose: () => void
}

export function SubmitPanel({ drafts, mine, busy, onBody, onSubmit, onClose }: SubmitPanelProps) {
  const n = drafts.comments.length
  const nothing = !drafts.body.trim() && !n
  return (
    <div className="mt-5 rounded-xl border border-acc/40 bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Post your review to GitHub</h2>
        <button onClick={onClose} className="text-[13px] text-ink3 hover:text-ink">
          Close
        </button>
      </div>
      <textarea
        value={drafts.body}
        onChange={(e) => onBody(e.target.value)}
        rows={3}
        placeholder="Summary (optional for an approval)"
        className="mt-3 w-full rounded-md border border-line2 bg-surface px-2.5 py-2 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
      />
      <p className="mt-1 text-[12px] text-ink3">
        {n ? `${n} line ${n === 1 ? 'comment' : 'comments'} will be posted with it.` : 'No line comments.'} Posting is
        public to everyone who can see the pull request.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => onSubmit('COMMENT')} disabled={!!busy || nothing}>
          {busy === 'COMMENT' && <Loader2 size={14} className="animate-spin" />} Comment
        </Button>
        {!mine && (
          <>
            <Button
              kind="primary"
              className="bg-add hover:opacity-90"
              onClick={() => onSubmit('APPROVE')}
              disabled={!!busy}
            >
              {busy === 'APPROVE' && <Loader2 size={14} className="animate-spin" />} Approve
            </Button>
            <Button className="text-del" onClick={() => onSubmit('REQUEST_CHANGES')} disabled={!!busy || nothing}>
              {busy === 'REQUEST_CHANGES' && <Loader2 size={14} className="animate-spin" />} Request changes
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
