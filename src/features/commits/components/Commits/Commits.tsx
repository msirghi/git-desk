// History of the current branch; a query searches every branch of this repo.
// Clicking a commit opens its details: full message, changed files with diffs, and "New branch".
import { UndoButton } from '../../../undo'
import { useEffect, useMemo, useState } from 'react'
import { GraphCell } from './GraphCell'
import { graphRows } from '../../../../lib/graph'
import { useListNav } from '../../../../lib/useListNav'
import { GitCommitHorizontal, Loader2, Search } from 'lucide-react'
import { CommitDetails } from '../CommitDetails'
import { RebaseDialog } from '../RebaseDialog'
import type { Commit, RepoSummary } from '../../../../../shared/types/index.ts'
import { api } from '../../../../lib/api'
import { ago } from '../../../../lib/time'
import { Refs } from '../../../../ui'
import { JiraLink } from '../../../jira'
import { EnvRefs } from '../../../deployments'
import { useEnvMarks } from '../../../../lib/deployments'
import { cx, short } from '../../../../lib/format'
import { useDeskContext } from '../../../../app/DeskContext'
import { asBool, useStored, writeStored } from '../../../../lib/storage'

export function Commits({ repo }: { repo: RepoSummary }) {
  const desk = useDeskContext()
  const [query, setQuery] = useState('')
  const graphKey = `git-desk:graph:${repo.id}`
  const [all] = useStored(graphKey, false, { parse: asBool })
  // off is the default: not kept
  const setAll = (on: boolean) => writeStored(graphKey, on || null)
  const nav = useListNav<HTMLDivElement>({ primary: true })
  const [list, setList] = useState<Commit[] | null>(null)
  const envMarks = useEnvMarks(repo)
  const { toast } = desk
  const version = desk.repoVersion(repo.id)
  const [picked, setPicked] = useState<string | null>(null)
  const [rewrite, setRewrite] = useState<number | null>(null)
  // Without a query the list is the current branch, newest first: rewritable.
  const onBranch = !query.trim() && !all && !!list
  const rows = useMemo(() => graphRows(list ?? []), [list])
  const width = Math.min(12, Math.max(1, ...rows.map((r) => r.width)))

  useEffect(() => {
    let stale = false
    const timer = setTimeout(
      () => {
        api
          .commits(repo.id, query.trim(), all)
          .then((c) => !stale && setList(c))
          .catch((e: Error) => !stale && (setList([]), toast(e.message, 'error')))
      },
      query ? 180 : 0,
    )
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [repo.id, query, all, version, toast])

  return (
    <div ref={nav}>
      <div className="relative flex items-center gap-3">
        <div className="relative flex-1">
          <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-ink3" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPicked(null)
            }}
            placeholder="Paste a hash or search messages on all branches"
            aria-label="Search commits by hash or message"
            data-list-filter
            className="h-11 w-full rounded-xl border border-line2 bg-surface pr-4 pl-11 text-[14px] outline-none focus:border-acc focus:ring-4 focus:ring-acc/15"
          />
        </div>
        <label
          className="flex shrink-0 cursor-pointer items-center gap-2 text-[13px] text-ink2"
          title="Branch graph: every branch with its merges, not only the current one (remembered for this repository)"
        >
          <input type="checkbox" className="accent-acc" checked={all} onChange={(e) => setAll(e.target.checked)} />
          Branch graph
        </label>
        <UndoButton repo={repo} />
      </div>

      {!list && (
        <div className="mt-6 flex items-center gap-2 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Reading history…
        </div>
      )}

      {rewrite !== null && list && (
        <RebaseDialog
          repo={repo}
          commits={list.slice(0, rewrite + 1)}
          base={list[rewrite].parents[0] ?? null}
          pushed={!!repo.upstream && rewrite + 1 > repo.ahead}
          onClose={() => setRewrite(null)}
        />
      )}
      {list && (
        <ol aria-label="Commits" className="mt-6">
          {list.map((c, i) => (
            <li key={c.hash} className="flex gap-2">
              <GraphCell row={rows[i]} width={width} head={c.refs.includes('HEAD')} />
              <div
                className={cx(
                  'mb-1 min-w-0 flex-1 rounded-xl border transition-colors',
                  picked === c.hash
                    ? 'border-line2 bg-surface'
                    : 'border-transparent hover:border-line hover:bg-surface',
                )}
              >
                <button
                  data-nav
                  onClick={() => setPicked(picked === c.hash ? null : c.hash)}
                  className="w-full px-4 py-3 text-left"
                  aria-expanded={picked === c.hash}
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="max-w-full truncate font-medium">{c.message}</span>
                    <JiraLink text={c.message} />
                    <Refs refs={c.refs} />
                    <EnvRefs marks={envMarks.get(c.hash)} repoId={repo.id} />
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[12px] text-ink3">
                    <GitCommitHorizontal size={13} />
                    <span className="font-mono text-acc">{short(c.hash)}</span>·<span>{c.author}</span>·
                    <span title={new Date(c.date).toLocaleString()} data-tip-info>
                      {ago(c.date)}
                    </span>
                  </div>
                </button>
                {picked === c.hash && (
                  <CommitDetails
                    repo={repo}
                    commit={c}
                    onRewrite={onBranch && !repo.detached ? () => setRewrite(list.indexOf(c)) : undefined}
                  />
                )}
              </div>
            </li>
          ))}
          {list.length === 0 && (
            <li className="py-4 text-[13px] text-ink2">
              {query ? `No commit matches “${query}”.` : 'No commits yet.'}
            </li>
          )}
        </ol>
      )}
    </div>
  )
}
