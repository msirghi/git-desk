// "For the agent" on a pull request: every unresolved review thread (file, line, the code
// and what was said) plus the general comments, as one Markdown text to hand to an agent:
// copy it, or save it as REVIEW.md in your local copy of the repository.
import { useEffect, useState } from 'react'
import { Bot, ClipboardCopy, FileText, Loader2 } from 'lucide-react'
import type { ConversationComment, PullComment, PullDetail } from '../../../shared/types.ts'
import { api, type PullKey } from '../../lib/api'
import { errorText, notify } from '../../lib/notify'
import type { Desk } from '../../useDesk'
import { Button } from '../../ui'
import { Dialog } from '../Dialog'

/** The code on a line of the pull request's diff, when it is in a hunk. */
function codeAt(detail: PullDetail, c: PullComment): string {
  const file = detail.files.find((f) => f.path === c.path)
  for (const h of file?.hunks ?? [])
    for (const l of h.lines) {
      const no = c.side === 'LEFT' ? l.oldNo : l.newNo
      if (no === c.line && (c.side === 'LEFT' ? l.type !== 'add' : l.type !== 'del')) return l.text
    }
  return ''
}

function reviewText(pr: PullKey, detail: PullDetail, conversation: ConversationComment[], me: string) {
  const threads = new Map<number, PullComment[]>()
  for (const c of detail.comments.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const root = c.replyTo ?? c.id
    threads.set(root, [...(threads.get(root) ?? []), c])
  }
  const open = [...threads.values()].filter((t) => !t[0].resolved)
  const general = conversation.filter((c) => c.author !== me && !/\[bot\]$/.test(c.author) && c.body.trim())
  const out = [
    `# Review of pull request #${pr.number}: ${detail.title}`,
    '',
    detail.url,
    '',
    'Address what the reviewers asked for below. Keep the rest of the code as it is.',
  ]
  if (open.length) {
    out.push('', '## Comments on the code')
    for (const t of open) {
      const c = t[0]
      const code = codeAt(detail, c)
      out.push('', `### ${c.path}:${c.startLine && c.startLine !== c.line ? `${c.startLine}-` : ''}${c.line}`)
      if (code.trim()) out.push('', '```', code, '```')
      out.push('')
      for (const x of t) out.push(`- ${x.author}: ${x.body.trim().replace(/\n/g, '\n  ')}`)
    }
  }
  if (general.length) {
    out.push('', '## General comments', '')
    for (const c of general) out.push(`- ${c.author}: ${c.body.trim().replace(/\n/g, '\n  ')}`)
  }
  if (!open.length && !general.length) out.push('', 'No open review comments.')
  return { text: out.join('\n') + '\n', count: open.length + general.length }
}

export function ForAgentButton({ pr, detail, desk }: { pr: PullKey; detail: PullDetail; desk: Desk }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        title="For the agent: the unresolved review comments, with their code, as one text to copy or save as REVIEW.md"
      >
        <Bot size={14} /> For the agent
      </Button>
      {open && <ForAgentDialog pr={pr} detail={detail} desk={desk} onClose={() => setOpen(false)} />}
    </>
  )
}

function ForAgentDialog({
  pr,
  detail,
  desk,
  onClose,
}: {
  pr: PullKey
  detail: PullDetail
  desk: Desk
  onClose: () => void
}) {
  const [text, setText] = useState<string | null>(null)
  const [count, setCount] = useState(0)
  const local = desk.repos?.find((r) => r.id === detail.localRepoId)
  useEffect(() => {
    api
      .conversation(pr)
      .catch(() => [])
      .then((conv) => {
        const r = reviewText(pr, detail, conv, desk.pulls?.login ?? '')
        setText(r.text)
        setCount(r.count)
      })
  }, [pr, detail, desk.pulls?.login])

  const copy = () =>
    navigator.clipboard.writeText(text ?? '').then(
      () => notify('Copied the review for the agent'),
      (e) => notify(errorText(e), 'error'),
    )
  const save = () =>
    local &&
    api.reviewFile(local.id, text ?? '').then(
      (r) => notify(`Saved ${r.file}: tell the agent to read REVIEW.md`),
      (e) => notify(errorText(e), 'error'),
    )

  return (
    <Dialog
      label="Review for the agent"
      onClose={onClose}
      className="flex max-h-[88vh] w-[min(46rem,94vw)] flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <h2 className="text-[16px] font-semibold">Review for the agent</h2>
      <p className="mt-1 text-[13px] text-ink2">
        {text === null
          ? 'Reading the comments…'
          : `${count} ${count === 1 ? 'comment' : 'comments'} to address. Edit the text if you like, then copy it or save it next to the code.`}
      </p>
      {text === null ? (
        <div className="mt-4 flex items-center gap-2 text-ink2">
          <Loader2 size={15} className="animate-spin" />
        </div>
      ) : (
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Review text"
          className="thin-scroll mt-4 min-h-[18rem] flex-1 resize-none rounded-lg border border-line2 bg-sunken p-3 font-mono text-[12px] leading-relaxed outline-none focus:border-acc"
        />
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>
          Close
        </Button>
        {local && (
          <Button
            disabled={text === null}
            onClick={() => void save()}
            title={`Write REVIEW.md in ${local.path}; git ignores it`}
          >
            <FileText size={14} /> {`Save REVIEW.md in ${local.name}`}
          </Button>
        )}
        <Button kind="primary" disabled={text === null} onClick={() => void copy()}>
          <ClipboardCopy size={14} /> Copy
        </Button>
      </div>
    </Dialog>
  )
}
