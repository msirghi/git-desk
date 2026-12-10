// The start page's left side: your open Jira issues, each with where its work is
// (a branch, a pull request) or nothing yet. Click one to open it.
import { useCallback, useEffect, useState } from 'react'
import { GitBranch, GitPullRequest, Loader2, RefreshCw } from 'lucide-react'
import type { JiraIssue, JiraLinks } from '../../../shared/types.ts'
import { cx } from '../../lib/format'
import { jiraApi, openIssue, rememberIssues } from '../../lib/jira'
import { errorText } from '../../lib/notify'
import { useListNav } from '../../lib/useListNav'
import { StatusPill } from './IssueChip'

type View = 'sprint' | 'open'
const VIEW_KEY = 'git-desk:jira-view'

function useTickets(version: number) {
  const [view, setViewState] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'open' ? 'open' : 'sprint'))
  const [issues, setIssues] = useState<JiraIssue[] | null>(null)
  const [sprints, setSprints] = useState(true)
  const [links, setLinks] = useState<Record<string, JiraLinks>>({})
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    jiraApi
      .mine(view)
      .then(async (r) => {
        if (!live) return
        setIssues(r.issues)
        setSprints(r.sprints)
        setError(null)
        rememberIssues(r.issues)
        const l = await jiraApi.links(r.issues.map((i) => i.key)).catch(() => ({}))
        if (live) setLinks(l)
      })
      .catch((e) => live && setError(errorText(e)))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [view, version, tick])

  const setView = (v: View) => {
    setLoading(true)
    setViewState(v)
    localStorage.setItem(VIEW_KEY, v)
  }
  return {
    view,
    setView,
    issues,
    sprints,
    links,
    error,
    loading,
    refresh: useCallback(() => {
      setLoading(true)
      setTick((t) => t + 1)
    }, []),
  }
}

export function Tickets({ version }: { version: number }) {
  const t = useTickets(version)
  const nav = useListNav<HTMLUListElement>()
  return (
    <section aria-label="Jira issues">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Tickets</h2>
        <div className="flex items-center gap-1">
          <div role="group" aria-label="Which issues" className="flex rounded-md border border-line2 p-0.5">
            {(['sprint', 'open'] as const).map((v) => (
              <button
                key={v}
                aria-pressed={t.view === v}
                onClick={() => t.setView(v)}
                className={cx(
                  'h-6 rounded px-2 text-[12px]',
                  t.view === v ? 'bg-sunken text-ink' : 'text-ink3 hover:text-ink2',
                )}
              >
                {v === 'sprint' ? 'Current sprint' : 'All open'}
              </button>
            ))}
          </div>
          <button
            onClick={t.refresh}
            title="Reload from Jira"
            className="flex h-7 w-7 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
          >
            {t.loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          </button>
        </div>
      </div>
      <p className="mt-1 text-[13px] text-ink2">
        {t.issues === null
          ? 'Reading Jira…'
          : `${t.issues.length} assigned to you${t.view === 'sprint' && !t.sprints ? ' · no sprints here, showing all open' : ''}`}
      </p>
      {t.error && <p className="mt-3 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{t.error}</p>}
      {t.issues && t.issues.length === 0 && !t.error && (
        <p className="mt-6 text-[13px] text-ink3">
          Nothing assigned to you{t.view === 'sprint' ? ' in this sprint' : ''}.
        </p>
      )}
      <ul ref={nav} aria-label="Tickets" className="mt-4 divide-y divide-line border-y border-line">
        {t.issues?.map((i) => (
          <Ticket key={i.key} issue={i} links={t.links[i.key]} />
        ))}
      </ul>
    </section>
  )
}

function Ticket({ issue, links }: { issue: JiraIssue; links?: JiraLinks }) {
  const branch = links?.branches.find((b) => b.current) ?? links?.branches[0]
  const pull = links?.pulls[0]
  return (
    <li>
      <button
        data-nav
        onClick={() => openIssue(issue.key)}
        className="-mx-3 flex w-[calc(100%+1.5rem)] flex-col gap-1 rounded-lg px-3 py-3 text-left hover:bg-surface"
      >
        <span className="flex w-full min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-[12px] text-ink2" data-no-translate>
            {issue.key}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium" data-no-translate>
            {issue.summary}
          </span>
          <StatusPill status={issue.status} />
        </span>
        <span className="flex w-full min-w-0 items-center gap-3 text-[12px] text-ink3">
          <span className="shrink-0">{issue.type}</span>
          {issue.priority && <span className="shrink-0">{issue.priority}</span>}
          {branch ? (
            <span className="flex min-w-0 items-center gap-1" title={`${branch.repoName}: ${branch.branch}`}>
              <GitBranch size={12} className="shrink-0" />
              <span className="shrink-0 text-ink2">{branch.repoName}</span>
              <span className="min-w-0 truncate font-mono">{branch.branch}</span>
            </span>
          ) : (
            <span className="text-acc">Not started</span>
          )}
          {pull && (
            <span className="flex shrink-0 items-center gap-1 text-ink2">
              <GitPullRequest size={12} /> #{pull.number}
              {pull.draft && ' draft'}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}
