// Blame and history of one file, in a panel over the review.
import { Dialog } from '../../../../../ui/Dialog'
import { useEffect, useState } from 'react'
import { GitPullRequest, Loader2, X } from 'lucide-react'
import { DiffView } from '../../../../../ui'
import type { BlameLine, Commit } from '../../../../../../shared/types/index.ts'
import { api } from '../../../../../lib/api'
import { editorName, openFile } from '../../../../../lib/editor'
import { cx, pullHash } from '../../../../../lib/format'
import { errorText, notify } from '../../../../../lib/notify'
import { ago } from '../../../../../lib/time'

type Tab = 'blame' | 'history'

export function FileInfo({
  repoId,
  path,
  rev,
  onClose,
}: {
  repoId: string
  path: string
  rev?: string
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>('blame')
  return (
    <Dialog
      label={`Blame and history of ${path}`}
      onClose={onClose}
      place="side"
      className="flex h-full w-full max-w-5xl flex-col border-l border-line bg-surface shadow-2xl"
    >
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{path}</span>
        <div className="flex rounded-md border border-line2 p-0.5 text-[12px]">
          {(['blame', 'history'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cx(
                'rounded px-2.5 py-1 capitalize',
                tab === t ? 'bg-acc text-white' : 'text-ink2 hover:text-ink',
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="rounded-md p-1 text-ink3 hover:bg-sunken hover:text-ink" title="Close">
          <X size={16} />
        </button>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-auto">
        {tab === 'blame' ? (
          <Blame repoId={repoId} path={path} rev={rev} />
        ) : (
          <HistoryList repoId={repoId} path={path} />
        )}
      </div>
    </Dialog>
  )
}

function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    load().then(
      (d) => live && setData(d),
      (e) => live && setError(errorText(e)),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when the inputs change
  }, deps)
  return { data, error }
}

function Status({ error }: { error: string | null }) {
  return error ? (
    <p className="p-4 text-[13px] text-del">{error}</p>
  ) : (
    <p className="flex items-center gap-2 p-4 text-[13px] text-ink2">
      <Loader2 size={14} className="animate-spin" /> Loading…
    </p>
  )
}

function Blame({ repoId, path, rev }: { repoId: string; path: string; rev?: string }) {
  const { data, error } = useLoad(() => api.blame(repoId, path, rev), [repoId, path, rev])
  if (!data) return <Status error={error} />
  return (
    <table className="w-full border-collapse font-mono text-[length:var(--code-size,12px)] leading-[calc(var(--code-size,12px)*1.66)]">
      <tbody>
        {data.map((l, i) => {
          const first = i === 0 || data[i - 1].hash !== l.hash || (!l.hash && !!data[i - 1].hash)
          return (
            <tr key={i} className={cx('group', first && i > 0 && 'border-t border-line')}>
              <BlameCell repoId={repoId} line={l} first={first} />
              <td
                className="w-10 cursor-pointer pr-2 text-right text-ink3 select-none hover:text-acc"
                title={`Open in ${editorName()}`}
                onClick={() => openFile(repoId, path, i + 1).catch((e) => notify(errorText(e), 'error'))}
              >
                {i + 1}
              </td>
              <td className={cx('pr-4 whitespace-pre', !l.hash && 'bg-add-soft')}>{l.text}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** The pull request that brought this commit in: GitHub knows it, or a squash merge's "(#123)". */
function PullLink({ repoId, line }: { repoId: string; line: BlameLine }) {
  const [busy, setBusy] = useState(false)
  if (!line.hash) return null
  const go = async () => {
    setBusy(true)
    try {
      const p = await api.commitPull(repoId, line.hash, line.summary)
      if (p) location.hash = pullHash(p).slice(1)
      else notify('No pull request found for this commit: it may have been pushed straight to the branch')
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <button
      onClick={() => void go()}
      title="Open the pull request that brought this line in"
      className={cx(
        'inline-flex shrink-0 items-center gap-0.5 rounded px-1 text-[11px] text-acc hover:bg-acc-soft',
        !busy && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
      )}
    >
      {busy ? <Loader2 size={11} className="animate-spin" /> : <GitPullRequest size={11} />} PR
    </button>
  )
}

function BlameCell({ repoId, line, first }: { repoId: string; line: BlameLine; first: boolean }) {
  return (
    <td className="w-72 max-w-72 border-r border-line px-3 align-top font-sans text-[12px] text-ink2">
      {first && (
        <div
          className="flex items-baseline gap-2 overflow-hidden"
          title={`${line.summary}\n${line.author}`}
          data-tip-info
        >
          <span className="shrink-0 font-mono text-[11px] text-ink3">
            {line.hash ? line.hash.slice(0, 7) : '·······'}
          </span>
          <span className="min-w-0 flex-1 truncate">{line.summary}</span>
          <PullLink repoId={repoId} line={line} />
          <span className="shrink-0 text-[11px] text-ink3">{line.time ? ago(line.time) : ''}</span>
        </div>
      )}
    </td>
  )
}

function HistoryList({ repoId, path }: { repoId: string; path: string }) {
  const { data, error } = useLoad(() => api.history(repoId, path), [repoId, path])
  const [picked, setPicked] = useState<string | null>(null)
  if (!data) return <Status error={error} />
  if (!data.length) return <p className="p-4 text-[13px] text-ink2">No commits yet.</p>
  return (
    <ul className="divide-y divide-line">
      {data.map((c: Commit) => (
        <li key={c.hash}>
          <button
            onClick={() => setPicked(picked === c.hash ? null : c.hash)}
            className={cx(
              'flex w-full items-baseline gap-3 px-4 py-2.5 text-left text-[13px] hover:bg-sunken',
              picked === c.hash && 'bg-sunken',
            )}
          >
            <span className="font-mono text-[12px] text-ink3">{c.hash.slice(0, 7)}</span>
            <span className="min-w-0 flex-1 truncate">{c.message.split('\n')[0]}</span>
            <span className="shrink-0 text-[12px] text-ink3">{c.author}</span>
            <span className="w-24 shrink-0 text-right text-[12px] text-ink3">{ago(c.date)}</span>
          </button>
          {picked === c.hash && <CommitFile repoId={repoId} hash={c.hash} path={path} />}
        </li>
      ))}
    </ul>
  )
}

/** What one commit did to this file (it may have had another name then). */
function CommitFile({ repoId, hash, path }: { repoId: string; hash: string; path: string }) {
  const { data, error } = useLoad(() => api.commit(repoId, hash), [repoId, hash])
  if (!data) return <Status error={error} />
  const name = path.split('/').pop()
  const file =
    data.files.find((f) => f.path === path || f.oldPath === path) ??
    (data.files.length === 1 ? data.files[0] : data.files.find((f) => f.path.split('/').pop() === name))
  if (!file) return <p className="px-4 pb-3 text-[13px] text-ink2">No change to this file in the diff.</p>
  return (
    <div className="border-t border-line">
      <DiffView file={file} source={{ kind: 'local', repoId, rev: hash, baseRev: `${hash}^` }} />
    </div>
  )
}
