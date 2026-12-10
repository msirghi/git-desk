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

type Order = 'board' | 'status' | 'priority' | 'updated'
const ORDER_KEY = 'git-desk:jira-order'
const ORDERS: [Order, string][] = [
  ['board', 'Board order'],
  ['status', 'By status'],
  ['priority', 'By priority'],
  ['updated', 'Recently updated'],
]

/** Work in progress first, then what is still to do, then what is done. */
const CATEGORY = { indeterminate: 0, new: 1, done: 2 } as const
const PRIORITY = ['highest', 'blocker', 'critical', 'high', 'major', 'medium', 'low', 'minor', 'lowest', 'trivial']
const priorityRank = (p: string | null) => {
  const i = PRIORITY.indexOf((p ?? '').toLowerCase())
  return i < 0 ? PRIORITY.length : i
}

/** The issues in the chosen order; "By status" also splits them into groups with a heading. */
function arrange(list: JiraIssue[], order: Order): { title: string | null; issues: JiraIssue[] }[] {
  if (order === 'priority')
    return [{ title: null, issues: list.toSorted((a, b) => priorityRank(a.priority) - priorityRank(b.priority)) }]
  if (order === 'updated')
    return [{ title: null, issues: list.toSorted((a, b) => Date.parse(b.updated) - Date.parse(a.updated)) }]
  if (order === 'board') return [{ title: null, issues: list }]
  const groups = new Map<string, JiraIssue[]>()
  for (const i of list) groups.set(i.status.name, [...(groups.get(i.status.name) ?? []), i])
  return [...groups.entries()]
    .sort(
      ([, a], [, b]) =>
        CATEGORY[a[0].status.category] - CATEGORY[b[0].status.category] ||
        a[0].status.name.localeCompare(b[0].status.name),
    )
    .map(([title, issues]) => ({ title, issues }))
}

function useTickets(version: number) {
  const [order, setOrderState] = useState<Order>(
    () => (ORDERS.find(([o]) => o === localStorage.getItem(ORDER_KEY))?.[0] ?? 'board') as Order,
  )
  const setOrder = (o: Order) => {
    setOrderState(o)
    localStorage.setItem(ORDER_KEY, o)
  }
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
    order,
    setOrder,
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
  const nav = useListNav<HTMLDivElement>()
  return (
    <section aria-label="Jira issues">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-[17px] font-semibold">Tickets</h2>
        <div className="flex flex-wrap items-center gap-1">
          <select
            aria-label="Order"
            value={t.order}
            onChange={(e) => t.setOrder(e.target.value as Order)}
            className="h-7 rounded-md border border-line2 bg-surface px-1.5 text-[12px] text-ink2 outline-none focus:border-acc"
          >
            {ORDERS.map(([o, label]) => (
              <option key={o} value={o}>
                {label}
              </option>
            ))}
          </select>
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
      <div ref={nav} className="mt-4">
        {t.issues &&
          arrange(t.issues, t.order).map((g) => (
            <div key={g.title ?? 'all'} className={g.title ? 'mt-5 first:mt-0' : undefined}>
              {g.title && (
                <h3 className="mb-1 flex items-center gap-2 text-[12px] font-medium text-ink2">
                  <StatusPill status={g.issues[0].status} />
                  <span className="tabular-nums">{g.issues.length}</span>
                </h3>
              )}
              <ul aria-label={g.title ?? 'Tickets'} className="divide-y divide-line border-y border-line">
                {g.issues.map((i) => (
                  <Ticket key={i.key} issue={i} links={t.links[i.key]} hideStatus={!!g.title} />
                ))}
              </ul>
            </div>
          ))}
      </div>
    </section>
  )
}

function Ticket({ issue, links, hideStatus }: { issue: JiraIssue; links?: JiraLinks; hideStatus?: boolean }) {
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
          {!hideStatus && <StatusPill status={issue.status} />}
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
