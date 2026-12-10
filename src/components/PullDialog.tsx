// Open a pull request for the current branch: title and description start from its
// commits; the branch is pushed first if it needs to be.
import { useEffect, useState } from 'react'
import { GitPullRequest, Loader2 } from 'lucide-react'
import type { PullDefaults, RepoSummary } from '../../shared/types.ts'
import { api } from '../lib/api'
import { Button } from '../ui'

export function PullDialog({
  repo,
  onClose,
  onDone,
  onError,
}: {
  repo: RepoSummary
  onClose: () => void
  onDone: (url: string, number: number) => void
  onError: (m: string) => void
}) {
  const [d, setD] = useState<PullDefaults | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [base, setBase] = useState('')
  const [draft, setDraft] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api
      .pullDefaults(repo.id)
      .then((x) => {
        setD(x)
        setTitle(x.title)
        setBody(x.body)
        setBase(x.base)
      })
      .catch((e: Error) => (onError(e.message), onClose()))
  }, [repo.id, onError, onClose])

  const submit = async () => {
    if (!title.trim() || busy) return
    setBusy(true)
    try {
      const r = await api.createPull(repo.id, { title, body, base, draft })
      onDone(r.url, r.number)
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  const field =
    'w-full rounded-md border border-line2 bg-surface px-3 py-2 text-[14px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl rounded-2xl border border-line bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h2 className="flex items-center gap-2 text-[16px] font-semibold">
          <GitPullRequest size={18} /> New pull request
        </h2>
        {!d ? (
          <p className="mt-4 flex items-center gap-2 text-[13px] text-ink2">
            <Loader2 size={14} className="animate-spin" /> Reading the branch…
          </p>
        ) : (
          <>
            <p className="mt-1 text-[13px] text-ink2">
              <span className="font-mono">{d.branch}</span> into{' '}
              <input
                value={base}
                onChange={(e) => setBase(e.target.value)}
                className="w-36 rounded border border-line2 bg-surface px-1.5 font-mono text-[13px] outline-none focus:border-acc"
              />{' '}
              · {d.commits} {d.commits === 1 ? 'commit' : 'commits'}
              {d.remote && <> · {d.remote}</>}
            </p>
            {d.commits === 0 && (
              <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">
                This branch has no commits that {base} doesn’t have yet.
              </p>
            )}
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              className={`mt-4 ${field}`}
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit()
              }}
              rows={8}
              placeholder="Description (Markdown)"
              className={`mt-3 ${field} font-mono text-[13px]`}
            />
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-[13px] text-ink2">
              <input
                type="checkbox"
                checked={draft}
                onChange={(e) => setDraft(e.target.checked)}
                className="accent-acc"
              />
              Open as a draft
            </label>
            <div className="mt-4 flex items-center justify-end gap-2">
              <span className="mr-auto text-[11px] text-ink3">
                {d.pushed ? 'The branch is pushed.' : 'The branch will be pushed first.'}
              </span>
              <Button kind="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button kind="primary" disabled={!title.trim() || busy} onClick={() => void submit()}>
                {busy && <Loader2 size={14} className="animate-spin" />}
                {d.pushed ? 'Open pull request' : 'Push & open pull request'}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
