// Which changes of a pull request to look at: all of them, only what is new since your
// last review, or one commit.
import { useEffect, useState } from 'react'
import type { FileChange, PullCommit, PullDetail } from '../../../shared/types.ts'
import { api, type PullKey } from '../../lib/api'
import { errorText, notify } from '../../lib/notify'

type View = 'all' | 'since' | `commit:${string}`

export function usePullView(pr: PullKey, detail: PullDetail | null) {
  const [view, setView] = useState<View>('all')
  const [commits, setCommits] = useState<PullCommit[]>([])
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const head = detail?.headSha
  const since = detail?.myReviewSha && detail.myReviewSha !== head ? detail.myReviewSha : null

  useEffect(() => {
    if (!head) return
    api.pullCommits(pr).then(setCommits, () => setCommits([]))
  }, [pr, head])

  useEffect(() => {
    if (view === 'all' || !head) return
    let live = true
    const load = view === 'since' && since ? api.pullCompare(pr, since, head) : api.pullCommitFiles(pr, view.slice(7))
    load.then(
      (f) => live && setFiles(f),
      (e) => live && (notify(errorText(e), 'error'), setView('all')),
    )
    return () => {
      live = false
    }
  }, [pr, view, head, since])

  const picker = (
    <select
      aria-label="Show changes"
      value={view}
      onChange={(e) => {
        setFiles(null)
        setView(e.target.value as View)
      }}
      className="h-8 max-w-[28rem] rounded-md border border-line2 bg-surface px-2 text-[13px] outline-none focus:border-acc"
    >
      <option value="all">All changes</option>
      {since && <option value="since">Since your last review ({since.slice(0, 7)})</option>}
      {commits.length > 1 && (
        <optgroup label="One commit">
          {commits.map((c, i) => (
            <option key={c.sha} value={`commit:${c.sha}`}>
              {i + 1}. {c.sha.slice(0, 7)} {c.message.split('\n')[0].slice(0, 70)}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  )
  return { all: view === 'all', files: view === 'all' ? null : files, picker, key: view }
}
