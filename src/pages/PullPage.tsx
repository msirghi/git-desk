// One pull request: its description, the same review screen as local changes (tree,
// colours, Viewed marks that reset when the author changes a file), comments on lines,
// and one "Post review" that sends the verdict and every comment to GitHub at once.
import { IssueChip } from '../components/jira/IssueChip'
import { Conversation, Description, StateButtons } from '../components/pull/Conversation'
import { usePageKeys } from '../lib/usePageKeys'
import { usePullView } from '../components/pull/usePullView'
import { Checks } from '../components/pull/Checks'
import { MergeButton } from '../components/pull/MergeButton'
import { Thread } from '../components/pull/Thread'
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ExternalLink, FlaskConical, GitBranch, Loader2, MessageSquarePlus, Send, Wand2 } from 'lucide-react'
import { ask } from '../lib/commands'
import { CommentBody } from '../components/pull/CommentBody'
import { People } from '../components/pull/People'
import type { DiffLine, DraftComment, PullComment, PullDetail, ReviewDraft } from '../../shared/types.ts'
import { Review } from '../components/Review'
import { api, type PullKey } from '../lib/api'
import type { Desk } from '../useDesk'
import { Button } from '../ui'
import { PullStatus } from './Pulls'
import { ForAgentButton } from '../components/pull/ForAgent'
import { keys } from '../lib/keyLabel'

const sideOf = (l: DiffLine): DraftComment['side'] => (l.type === 'del' ? 'LEFT' : 'RIGHT')
const lineOf = (l: DiffLine) => (l.type === 'del' ? l.oldNo : l.newNo) ?? 0
const keyOf = (path: string, side: string, line: number) => `${path}:${side}:${line}`

interface Drafts {
  body: string
  comments: DraftComment[]
}

function useDrafts(storageKey: string) {
  const [drafts, setDrafts] = useState<Drafts>(() => {
    try {
      return (JSON.parse(localStorage.getItem(storageKey) ?? '') as Drafts) ?? { body: '', comments: [] }
    } catch {
      return { body: '', comments: [] }
    }
  })
  const save = (next: Drafts) => {
    setDrafts(next)
    if (next.body || next.comments.length) localStorage.setItem(storageKey, JSON.stringify(next))
    else localStorage.removeItem(storageKey)
  }
  return [drafts, save] as const
}

/** Comments on one line, grouped into threads (first comment, then its replies). */
function threadsOf(comments: PullComment[]): PullComment[][] {
  const groups = new Map<number, PullComment[]>()
  for (const c of comments.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const root = c.replyTo ?? c.id
    groups.set(root, [...(groups.get(root) ?? []), c])
  }
  return [...groups.values()].map((g) => g.toSorted((a, b) => Number(!!a.replyTo) - Number(!!b.replyTo)))
}

export function PullPage({
  pr,
  desk,
  onBack,
  backLabel = 'Pull requests',
}: {
  pr: PullKey
  desk: Desk
  onBack: () => void
  backLabel?: string
}) {
  usePageKeys({ u: onBack })
  const [detail, setDetail] = useState<PullDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [drafts, setDrafts] = useDrafts(`git-desk:review:${pr.host}/${pr.repo}#${pr.number}`)
  const [editing, setEditing] = useState<{ path: string; side: DraftComment['side']; line: number } | null>(null)
  const [lineText, setLineText] = useState('')
  const [text, setText] = useState('')
  const [submitOpen, setSubmitOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const { toast, version, bump, loadPulls } = desk
  const pv = usePullView(pr, detail)

  const load = useCallback(() => {
    api
      .pull(pr)
      .then((d) => (setDetail(d), setError(null)))
      .catch((e: Error) => setError(e.message))
  }, [pr])

  useEffect(() => {
    load()
  }, [load, version])

  const listed = [...(desk.pulls?.reviewRequested ?? []), ...(desk.pulls?.reviewed ?? []), ...(desk.pulls?.mine ?? [])]
  const summary = listed.find((p) => p.repo === pr.repo && p.number === pr.number && p.host === pr.host)
  const mine = !!detail && detail.author === desk.pulls?.login

  if (error)
    return (
      <>
        <Back onBack={onBack} label={backLabel} />
        <div className="mt-6 rounded-lg bg-del-soft px-4 py-3 text-[13px] text-del">{error}</div>
      </>
    )
  if (!detail)
    return (
      <>
        <Back onBack={onBack} label={backLabel} />
        <div className="mt-6 flex items-center gap-2 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Reading {pr.repo}#{pr.number}…
        </div>
      </>
    )

  const threads = new Map<string, PullComment[]>()
  for (const c of detail.comments) {
    const k = keyOf(c.path, c.side, c.line)
    threads.set(k, [...(threads.get(k) ?? []), c])
  }

  const viewed = (path: string, key: string, value: boolean) => {
    setDetail(
      (d) =>
        d && {
          ...d,
          files: d.files.map((f) => (f.path === path ? { ...f, reviewed: value, changedSinceReview: false } : f)),
        },
    )
    api.pullViewed(pr, path, key, value).catch((e: Error) => toast(e.message, 'error'))
  }

  const startComment = (path: string, l: DiffLine) => {
    const line = lineOf(l)
    if (!line) return
    setEditing({ path, side: sideOf(l), line })
    setLineText(l.text)
    setText('')
  }
  const addDraft = () => {
    if (!editing || !text.trim()) return
    setDrafts({ ...drafts, comments: [...drafts.comments, { ...editing, body: text.trim() }] })
    setEditing(null)
    setText('')
  }
  const removeDraft = (c: DraftComment) => setDrafts({ ...drafts, comments: drafts.comments.filter((x) => x !== c) })

  const local = desk.repos?.find((r) => r.id === detail.localRepoId)
  const applyHere = detail.state === 'open' && !!local && local.branch === detail.headRef
  const applySuggestion = (c: PullComment, suggestion: string) =>
    void desk.rewrite(
      local!.id,
      () =>
        api.applySuggestion(local!.id, {
          path: c.path,
          startLine: c.startLine ?? c.line,
          line: c.line,
          text: suggestion,
          branch: detail.headRef,
        }),
      `Applied to ${c.path.split('/').pop()}: commit it in ${local!.name}`,
    )

  const below = (path: string, l: DiffLine) => {
    const line = lineOf(l)
    if (!line) return null
    const side = sideOf(l)
    const k = keyOf(path, side, line)
    const existing = threads.get(k) ?? []
    const mineHere = drafts.comments.filter((c) => keyOf(c.path, c.side, c.line) === k)
    const isEditing = editing && keyOf(editing.path, editing.side, editing.line) === k
    if (!existing.length && !mineHere.length && !isEditing) return null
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
              {editing.side === 'RIGHT' && !text.includes('```suggestion') && (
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

  const checkout = async () => {
    setBusy('checkout')
    try {
      const { repoId } = await api.checkout(pr)
      toast(`Checked out ${detail.headRef}`)
      bump()
      location.hash = `/repo/${repoId}`
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  /** The pull request in a folder of its own (test/pr-N), then its branch test. */
  const testPull = async () => {
    setBusy('test')
    try {
      const { path, note } = await api.pullTestFolder(pr)
      const folder = (await api.repos()).find((r) => r.path === path)
      if (!folder) throw new Error(`Made ${path}, but it is outside the folders Reef shows`)
      toast(note)
      bump()
      location.hash = `/repo/${folder.id}?tab=copilot`
      ask('test-branch')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  const submit = async (event: ReviewDraft['event']) => {
    setBusy(event)
    try {
      await api.submitReview(pr, {
        event,
        body: drafts.body,
        commitId: detail.headSha,
        comments: drafts.comments,
      })
      setDrafts({ body: '', comments: [] })
      setSubmitOpen(false)
      toast(event === 'APPROVE' ? 'Approved' : event === 'REQUEST_CHANGES' ? 'Changes requested' : 'Review posted')
      load()
      void loadPulls(true)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Back onBack={onBack} label={backLabel} />
      <div className="mt-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-[min(100%,20rem)] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {detail.title} <span className="font-normal text-ink3">#{pr.number}</span>
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink2">
            <span className="font-mono text-[12px]">{pr.repo}</span>
            <span>· by {detail.author}</span>
            <span className="inline-flex min-w-0 items-center gap-1 font-mono text-[12px]">
              <GitBranch size={13} className="text-ink3" /> {detail.baseRef} ← {detail.headRef}
            </span>
            <span className="inline-flex min-w-0">
              <IssueChip text={`${detail.headRef} ${detail.title}`} withSummary />
            </span>
            {detail.draft && detail.state === 'open' && (
              <span className="rounded bg-sunken px-1.5 py-0.5 text-[11px] text-ink2">Draft</span>
            )}
            {detail.state !== 'open' && (
              <span className="rounded bg-sunken px-1.5 py-0.5 text-[11px] text-ink2">
                {detail.state === 'merged' ? 'Merged' : 'Closed'}
              </span>
            )}
            {summary && <PullStatus pull={summary} />}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={detail.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] text-ink2 hover:bg-sunken hover:text-ink"
          >
            <ExternalLink size={14} /> GitHub
          </a>
          <StateButtons pr={pr} detail={detail} onChange={load} />
          {detail.state === 'open' && (
            <MergeButton
              pr={pr}
              blocked={
                detail.mergeable === false
                  ? 'GitHub says it can’t be merged yet (conflicts or required checks).'
                  : detail.checks.some((c) => c.state === 'failure')
                    ? 'Some checks failed.'
                    : null
              }
              onDone={() => {
                load()
                void loadPulls(true)
              }}
            />
          )}
          {detail.state === 'open' && <ForAgentButton pr={pr} detail={detail} desk={desk} />}
          {detail.localRepoId && detail.state === 'open' && (
            <Button
              onClick={() => void testPull()}
              disabled={!!busy}
              title="Test it with Copilot in a folder of its own (test/pr-N): your own work stays as it is"
            >
              {busy === 'test' ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />} Test
            </Button>
          )}
          {detail.localRepoId && (
            <Button onClick={() => void checkout()} disabled={!!busy}>
              {busy === 'checkout' ? <Loader2 size={14} className="animate-spin" /> : <GitBranch size={14} />} Check out
            </Button>
          )}
          {detail.state === 'open' && (
            <Button kind="primary" onClick={() => setSubmitOpen(!submitOpen)}>
              <Send size={14} /> Review
              {drafts.comments.length > 0 && (
                <span className="rounded-full bg-white/25 px-1.5 text-[11px]">{drafts.comments.length}</span>
              )}
            </Button>
          )}
        </div>
      </div>

      <People pr={pr} detail={detail} onChange={load} />

      {submitOpen && (
        <SubmitPanel
          drafts={drafts}
          mine={mine}
          busy={busy}
          onBody={(body) => setDrafts({ ...drafts, body })}
          onSubmit={(e) => void submit(e)}
          onClose={() => setSubmitOpen(false)}
        />
      )}

      <Description pr={pr} detail={detail} onChange={load} />
      <Checks pr={pr} checks={detail.checks} onChange={load} />
      <Conversation pr={pr} open={detail.state === 'open'} />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {pv.picker}
        <p className="flex items-center gap-1.5 text-[12px] text-ink3">
          <MessageSquarePlus size={13} />{' '}
          {pv.key.startsWith('commit:')
            ? 'One commit: comment from “All changes”.'
            : 'Click a line number to comment on that line.'}
        </p>
        {!pv.all && !pv.files && (
          <span className="flex items-center gap-1.5 text-[12px] text-ink2">
            <Loader2 size={12} className="animate-spin" /> Loading…
          </span>
        )}
      </div>
      <div className="mt-3">
        <Review
          key={pv.key}
          files={pv.all ? detail.files : (pv.files ?? [])}
          source={{
            kind: 'pull',
            host: pr.host,
            repo: pr.repo,
            sha: pv.key.startsWith('commit:') ? pv.key.slice(7) : detail.headSha,
            baseSha: detail.baseSha,
            localRepoId: detail.localRepoId,
          }}
          back={{ label: backLabel, onClick: onBack }}
          barActions={
            detail.state === 'open' && (
              <Button
                kind="primary"
                className="h-7 px-2.5 text-[12px]"
                onClick={() => {
                  setSubmitOpen(true)
                  window.scrollTo({ top: 0 })
                }}
              >
                <Send size={13} /> Review
                {drafts.comments.length > 0 && (
                  <span className="rounded-full bg-white/25 px-1.5 text-[11px]">{drafts.comments.length}</span>
                )}
              </Button>
            )
          }
          onViewed={pv.all ? (f, value) => viewed(f.path, f.key, value) : undefined}
          annotations={
            pv.key.startsWith('commit:')
              ? undefined
              : { below, onComment: detail.state === 'open' ? startComment : undefined }
          }
        />
      </div>
    </>
  )
}

function Back({ onBack, label }: { onBack: () => void; label: string }) {
  return (
    <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
      <ArrowLeft size={14} /> {label}
    </button>
  )
}

function SubmitPanel({
  drafts,
  mine,
  busy,
  onBody,
  onSubmit,
  onClose,
}: {
  drafts: Drafts
  mine: boolean
  busy: string | null
  onBody: (body: string) => void
  onSubmit: (event: ReviewDraft['event']) => void
  onClose: () => void
}) {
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
