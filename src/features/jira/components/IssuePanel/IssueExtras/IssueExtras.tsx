// More of an issue in its panel: its subtasks and linked issues (click one to open it), and
// "Post an update": a comment written from the work on its branches, edited before posting.
import { useState } from 'react'
import { Link2, ListTree, Loader2, MessageSquarePlus, Send } from 'lucide-react'
import type { JiraIssueDetail, JiraRef } from '../../../../../../shared/types/index.ts'
import { jiraApi, openIssue } from '../../../../../lib/jira'
import { errorText, notify } from '../../../../../lib/notify'
import { Button } from '../../../../../ui'
import { StatusPill } from '../../IssueChip'

function RefRow({ r, note }: { r: JiraRef; note?: string }) {
  return (
    <li>
      <button
        onClick={() => openIssue(r.key)}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-sunken"
      >
        {note && <span className="w-24 shrink-0 truncate text-[12px] text-ink3">{note}</span>}
        <span className="shrink-0 font-mono text-[12px] text-ink2">{r.key}</span>
        <span className="min-w-0 flex-1 truncate" data-no-translate>
          {r.summary}
        </span>
        <StatusPill status={r.status} className="shrink-0" />
      </button>
    </li>
  )
}

export function Related({ issue }: { issue: JiraIssueDetail }) {
  if (!issue.subtasks.length && !issue.related.length) return null
  const done = issue.subtasks.filter((s) => s.status.category === 'done').length
  return (
    <>
      {issue.subtasks.length > 0 && (
        <section className="mt-5">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
            <ListTree size={14} /> Subtasks
            <span className="font-normal text-ink3">{`${done} of ${issue.subtasks.length} done`}</span>
          </h3>
          <ul className="mt-1.5 space-y-0.5">
            {issue.subtasks.map((s) => (
              <RefRow key={s.key} r={s} />
            ))}
          </ul>
        </section>
      )}
      {issue.related.length > 0 && (
        <section className="mt-5">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
            <Link2 size={14} /> Linked issues
          </h3>
          <ul className="mt-1.5 space-y-0.5">
            {issue.related.map((l) => (
              <RefRow key={`${l.relation}:${l.issue.key}`} r={l.issue} note={l.relation} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

export function PostUpdate({ issueKey }: { issueKey: string }) {
  const [text, setText] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const draft = async () => {
    setBusy(true)
    try {
      setText((await jiraApi.updateDraft(issueKey)).text)
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const post = async () => {
    if (!text?.trim()) return
    setBusy(true)
    try {
      await jiraApi.comment(issueKey, text)
      notify(`Posted the update on ${issueKey}`)
      setText(null)
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  if (text === null)
    return (
      <Button
        kind="secondary"
        className="h-8 text-[13px]"
        disabled={busy}
        onClick={() => void draft()}
        title="Post an update: a comment on the issue, written from the commits and pull requests of its branches. You edit it before it goes"
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : <MessageSquarePlus size={14} />} Post an update
      </Button>
    )
  return (
    <div className="mt-2 w-full">
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Update to post"
        rows={8}
        className="w-full rounded-lg border border-line2 bg-surface p-2.5 text-[13px] leading-relaxed outline-none focus:border-acc"
      />
      <div className="mt-2 flex items-center justify-end gap-2">
        <span className="mr-auto text-[12px] text-ink3">{`Posted as a comment on ${issueKey}, by you.`}</span>
        <Button kind="ghost" onClick={() => setText(null)} disabled={busy}>
          Cancel
        </Button>
        <Button kind="primary" onClick={() => void post()} disabled={busy || !text.trim()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Post
        </Button>
      </div>
    </div>
  )
}
