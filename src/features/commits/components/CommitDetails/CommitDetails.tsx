// What one commit did: the full message, who and when, the files it changed (each opens
// to its diff), and "New branch from here".
import { StartBisect } from '../../../bisect'
import { useEffect, useState } from 'react'
import { Bug, Check, Cherry, ChevronDown, ChevronRight, Copy, GitBranch, History, Loader2, Undo2 } from 'lucide-react'
import type { Commit, CommitDetail, RepoSummary } from '../../../../../shared/types/index.ts'
import { api } from '../../../../lib/api'
import { cx, isBranchName, short } from '../../../../lib/format'
import { Button, DiffView, FileIcon, LineStats } from '../../../../ui'
import { useDeskContext } from '../../../../app/DeskContext'

/** Open every file at once when the whole commit is this small. */
const OPEN_ALL_UNDER_LINES = 300

export function CommitDetails({
  repo,
  commit,
  onRewrite,
}: {
  repo: RepoSummary
  commit: Commit
  /** Present when the commit is on the current branch: rewrite history from it. */
  onRewrite?: () => void
}) {
  const desk = useDeskContext()
  const [detail, setDetail] = useState<CommitDetail | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [branching, setBranching] = useState(false)
  const [copied, setCopied] = useState(false)
  const [bisecting, setBisecting] = useState(false)

  useEffect(() => {
    let stale = false
    api
      .commit(repo.id, commit.hash)
      .then((d) => !stale && setDetail(d))
      .catch((e: Error) => !stale && setFailed(e.message))
    return () => {
      stale = true
    }
  }, [repo.id, commit.hash])

  const copy = () => {
    void navigator.clipboard.writeText(commit.hash).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  const body = detail?.message.split('\n').slice(1).join('\n').trim()
  const added = detail?.files.reduce((n, f) => n + f.additions, 0) ?? 0
  const removed = detail?.files.reduce((n, f) => n + f.deletions, 0) ?? 0
  const openAll = added + removed <= OPEN_ALL_UNDER_LINES
  const isOpen = (path: string) => open[path] ?? openAll

  return (
    <div className="border-t border-line px-4 pt-3 pb-4">
      {/* who, when, which commit */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-ink2">
        <span>
          {commit.author} · {new Date(commit.date).toLocaleString()}
        </span>
        <button onClick={copy} className="flex items-center gap-1 font-mono hover:text-ink" title="Copy full hash">
          {copied ? <Check size={12} className="text-add" /> : <Copy size={12} />}
          {copied ? 'Copied' : commit.hash.slice(0, 12)}
        </button>
        {detail && detail.parents.length > 1 && (
          <span className="rounded bg-sunken px-1.5 py-px">Merge · changes against {short(detail.parents[0])}</span>
        )}
        <span className="flex-1" />
        {onRewrite && (
          <Button
            className="h-7 px-2.5 text-[12px]"
            onClick={onRewrite}
            title="Reorder, squash, reword or drop this commit and the ones after it"
          >
            <History size={13} /> Rewrite from here
          </Button>
        )}
        {onRewrite ? (
          <Button
            className="h-7 px-2.5 text-[12px]"
            title="Add a new commit that undoes this one"
            onClick={() =>
              void desk.rewrite(repo.id, () => api.revert(repo.id, commit.hash), `Reverted ${short(commit.hash)}`)
            }
          >
            <Undo2 size={13} /> Revert
          </Button>
        ) : (
          <Button
            className="h-7 px-2.5 text-[12px]"
            title={`Apply this commit on top of ${repo.branch}`}
            onClick={() =>
              void desk.rewrite(
                repo.id,
                () => api.cherryPick(repo.id, commit.hash),
                `Cherry-picked ${short(commit.hash)} onto ${repo.branch}`,
              )
            }
          >
            <Cherry size={13} /> Cherry-pick
          </Button>
        )}
        <Button className="h-7 px-2.5 text-[12px]" onClick={() => setBranching(!branching)}>
          <GitBranch size={13} /> New branch from here
        </Button>
        {onRewrite && (
          <Button
            kind="ghost"
            className="h-7 px-2.5 text-[12px]"
            title="Broken here? Find the commit that broke it"
            onClick={() => setBisecting(true)}
          >
            <Bug size={13} /> Find when it broke
          </Button>
        )}
      </div>
      {bisecting && <StartBisect repo={repo} commit={commit} onClose={() => setBisecting(false)} />}

      {branching && (
        <InlineBranch
          commit={commit}
          onCreate={(name) => desk.createBranch(repo.id, name, commit.hash)}
          onDone={() => setBranching(false)}
        />
      )}

      {body && <p className="mt-3 text-[13px] whitespace-pre-wrap text-ink2">{body}</p>}

      {failed && <p className="mt-3 text-[13px] text-del">{failed}</p>}
      {!detail && !failed && (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-ink2">
          <Loader2 size={14} className="animate-spin" /> Reading the commit…
        </div>
      )}

      {detail && (
        <>
          <div className="mt-4 text-[12px] text-ink3">
            {detail.files.length === 0
              ? 'No file changes'
              : `${detail.files.length} file${detail.files.length === 1 ? '' : 's'} changed · `}
            {detail.files.length > 0 && (
              <span className="font-mono">
                <span className="text-add">+{added}</span> <span className="text-del">−{removed}</span>
              </span>
            )}
          </div>
          <div className="mt-2 space-y-2">
            {detail.files.map((f) => {
              const expanded = isOpen(f.path)
              const dir = f.path.split('/').slice(0, -1).join('/')
              return (
                <section key={f.path} className="overflow-hidden rounded-lg border border-line">
                  <button
                    onClick={() => setOpen((o) => ({ ...o, [f.path]: !expanded }))}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-sunken"
                  >
                    {expanded ? (
                      <ChevronDown size={14} className="shrink-0 text-ink3" />
                    ) : (
                      <ChevronRight size={14} className="shrink-0 text-ink3" />
                    )}
                    <FileIcon status={f.status} />
                    <span className="truncate text-[13px] font-medium">{f.path.split('/').pop()}</span>
                    {dir && <span className="hidden truncate text-[12px] text-ink3 sm:inline">{dir}</span>}
                    <span className="flex-1" />
                    {f.hunks.length > 0 && <LineStats file={f} />}
                  </button>
                  {expanded && (
                    <div className="border-t border-line">
                      <DiffView
                        file={f}
                        source={{ kind: 'local', repoId: repo.id, rev: commit.hash, baseRev: `${commit.hash}^` }}
                      />
                    </div>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function InlineBranch({
  commit,
  onCreate,
  onDone,
}: {
  commit: Commit
  onCreate: (name: string) => Promise<boolean>
  onDone: () => void
}) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const valid = isBranchName(name)
  const submit = async () => {
    if (!valid || saving) return
    setSaving(true)
    const ok = await onCreate(name)
    setSaving(false)
    if (ok) onDone()
  }
  return (
    <div className={cx('mt-3 flex items-center gap-2 rounded-lg bg-acc-soft p-2.5')}>
      <GitBranch size={15} className="ml-1 shrink-0 text-acc" />
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void submit()
          if (e.key === 'Escape') onDone()
        }}
        placeholder={`New branch from ${short(commit.hash)}`}
        className="h-8 min-w-0 flex-1 rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc"
      />
      <Button kind="primary" disabled={!valid || saving} onClick={() => void submit()}>
        {saving && <Loader2 size={14} className="animate-spin" />} Create and switch
      </Button>
    </div>
  )
}
