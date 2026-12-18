// The start page's left side: your open Jira issues, each with where its work is
// (a branch, a pull request) or nothing yet. Click one to open it.
import { useCallback, useEffect, useState } from 'react'
import {
  ArrowDownUp,
  CalendarRange,
  GitBranch,
  GitPullRequest,
  ListTodo,
  Loader2,
  MoreHorizontal,
  RefreshCw,
} from 'lucide-react'
import type { JiraIssue, JiraLinks } from '../../../shared/types.ts'
import { MENU_ITEM, MenuButton, MenuLine, MenuToggle } from '../MenuButton'
import { jiraApi, openIssue, rememberIssues } from '../../lib/jira'
import { errorText } from '../../lib/notify'
import { useListNav } from '../../lib/useListNav'
import { StatusPill } from './IssueChip'
import { TicketMenu } from './TicketMenu'
import { oneOf, readStored, useStored, writeStored } from '../../lib/storage'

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
  const [order, setOrder] = useStored<Order>(ORDER_KEY, 'board', { parse: oneOf(ORDERS.map(([o]) => o)) })
  const [view, setViewState] = useState<View>(() =>
    readStored<View>(VIEW_KEY, 'sprint', { parse: oneOf<View>(['open', 'sprint']) }),
  )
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
    writeStored(VIEW_KEY, v)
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
  const fallback = t.view === 'sprint' && !t.sprints
  return (
    <section aria-label="Jira issues">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          Tickets
          {t.issues && <span className="font-normal text-ink3 tabular-nums">{t.issues.length}</span>}
          {t.loading && <Loader2 size={13} className="animate-spin text-ink3" aria-label="Reading Jira" />}
        </h2>
        <MenuButton title="Which tickets, in what order" icon={<MoreHorizontal size={16} />} width="w-56">
          {(['sprint', 'open'] as const).map((v) => (
            <MenuToggle
              key={v}
              on={t.view === v}
              onChange={() => t.setView(v)}
              icon={v === 'sprint' ? <CalendarRange size={14} /> : <ListTodo size={14} />}
              label={v === 'sprint' ? 'Current sprint' : 'All open'}
            />
          ))}
          <MenuLine />
          {ORDERS.map(([o, label]) => (
            <MenuToggle
              key={o}
              on={t.order === o}
              onChange={() => t.setOrder(o)}
              icon={<ArrowDownUp size={14} />}
              label={label}
            />
          ))}
          <MenuLine />
          <button role="menuitem" onClick={t.refresh} className={MENU_ITEM}>
            <RefreshCw size={14} /> Reload from Jira
          </button>
        </MenuButton>
      </div>
      {(t.issues === null || fallback) && (
        <p className="mt-1 text-[12px] text-ink3">
          {t.issues === null ? 'Reading Jira…' : 'No sprints here, showing all open'}
        </p>
      )}
      {t.error && <p className="mt-3 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{t.error}</p>}
      {t.issues && t.issues.length === 0 && !t.error && (
        <p className="mt-3 text-[13px] text-ink3">
          Nothing assigned to you{t.view === 'sprint' ? ' in this sprint' : ''}.
        </p>
      )}
      <div ref={nav} className="mt-2">
        {t.issues &&
          arrange(t.issues, t.order).map((g) => (
            <div key={g.title ?? 'all'} className={g.title ? 'mt-4 first:mt-0' : undefined}>
              {g.title && (
                <h3 className="mb-0.5 flex items-center gap-2 text-[12px] font-medium text-ink2">
                  <StatusPill status={g.issues[0].status} />
                  <span className="text-ink3 tabular-nums">{g.issues.length}</span>
                </h3>
              )}
              <ul aria-label={g.title ?? 'Tickets'}>
                {g.issues.map((i) => (
                  <Ticket key={i.key} issue={i} links={t.links[i.key]} hideStatus={!!g.title} />
                ))}
              </ul>
            </div>
          ))}
      </div>
      <TicketMenu issues={t.issues} links={t.links} />
    </section>
  )
}

/** One ticket on one quiet line, and where its work is under it; type and priority in the tooltip. */
function Ticket({ issue, links, hideStatus }: { issue: JiraIssue; links?: JiraLinks; hideStatus?: boolean }) {
  const branch = links?.branches.find((b) => b.current) ?? links?.branches[0]
  const pull = links?.pulls[0]
  const tip = [
    `${issue.key} ${issue.summary}`,
    [issue.type, issue.priority, issue.status.name].filter(Boolean).join(' · '),
    branch && `${branch.repoName}: ${branch.branch}`,
  ]
    .filter(Boolean)
    .join('\n')
  return (
    <li>
      <button
        data-nav
        data-ticket={issue.key}
        onClick={() => openIssue(issue.key)}
        title={tip}
        data-tip-info
        className="-mx-2 flex w-[calc(100%+1rem)] flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none"
      >
        <span className="flex w-full min-w-0 items-center gap-2.5">
          <span className="w-[4.5rem] shrink-0 truncate font-mono text-[11px] text-ink3" data-no-translate>
            {issue.key}
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px]" data-no-translate>
            {issue.summary}
          </span>
          {!hideStatus && <StatusPill status={issue.status} />}
        </span>
        {(branch || pull) && (
          <span className="ml-[5.125rem] flex min-w-0 items-center gap-3 text-[11px] text-ink3">
            {branch && (
              <span className="flex min-w-0 items-center gap-1">
                <GitBranch size={11} className="shrink-0" />
                <span className="min-w-0 truncate font-mono">{branch.branch}</span>
              </span>
            )}
            {pull && (
              <span className="flex shrink-0 items-center gap-1">
                <GitPullRequest size={11} /> #{pull.number}
                {pull.draft && ' draft'}
              </span>
            )}
          </span>
        )}
      </button>
    </li>
  )
}
