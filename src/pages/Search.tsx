// One search for everything: repositories first (by name, branch or path; instant),
// then pull requests (by number or title), then commits from every repository's history (by hash or message).
// ⌘K or / focuses it; ↑ ↓ moves; Enter opens a repository or branches from a commit.
import { useEffect, useRef, useState } from 'react'
import {
  ChevronRight,
  Command as CommandKey,
  FolderGit2,
  GitBranch,
  GitPullRequest,
  Loader2,
  Search,
  Ticket,
  Zap,
} from 'lucide-react'
import type { JiraIssue, JiraSettings } from '../../shared/types.ts'
import { issueKeysFor, jiraOn, knownIssues, openIssue, useJiraSettings } from '../lib/jira'
import { IssueLine } from '../components/jira/IssueChip'
import { matchCommands, type Command } from '../lib/commands'
import type { CodeHit, CommitHit, PullLists, PullRequest, RepoSummary } from '../../shared/types.ts'
import { openFile } from '../lib/editor'
import { isFavorite } from '../lib/favorites'
import { errorText, notify } from '../lib/notify'
import { api } from '../lib/api'
import { ago } from '../lib/time'
import { cx, pullHash, short } from '../lib/format'
import { BranchName, RepoStatus } from '../ui'

const MAX_REPOS = 6
const TICKET = /^[A-Za-z][A-Za-z0-9]+-\d+$/

/** Jira issues: the key typed (PROJ-123), or words from the summary of issues seen so far. */
function matchIssues(q: string, s: JiraSettings | null): Item[] {
  if (!jiraOn(s)) return []
  const exact = issueKeysFor(q, s)
  const known = knownIssues()
  const out: Item[] = exact.map((key) => ({ kind: 'issue', key, issue: known.find((i) => i.key === key) ?? null }))
  if (q.trim().length >= 3 && !/^#?\d+$/.test(q.trim())) {
    const w = q.trim().toLowerCase()
    for (const i of known)
      if (!exact.includes(i.key) && (i.summary.toLowerCase().includes(w) || i.key.toLowerCase().startsWith(w)))
        out.push({ kind: 'issue', key: i.key, issue: i })
  }
  return out.slice(0, 5)
}

function matchRepos(repos: RepoSummary[], q: string): RepoSummary[] {
  const s = q.toLowerCase()
  const score = (r: RepoSummary) => {
    const name = r.name.toLowerCase()
    if (name === s) return 0
    if (name.startsWith(s)) return 1
    if (name.includes(s)) return 2
    if (r.branch.toLowerCase().includes(s)) return 3
    if (r.path.toLowerCase().includes(s)) return 4
    return -1
  }
  return repos
    .map((r) => ({ r, s: score(r) }))
    .filter((x) => x.s >= 0)
    .sort(
      (a, b) =>
        a.s - b.s || Number(isFavorite(b.r.id)) - Number(isFavorite(a.r.id)) || a.r.name.localeCompare(b.r.name),
    )
    .slice(0, MAX_REPOS)
    .map((x) => x.r)
}

function matchPulls(pulls: PullLists | null, q: string): PullRequest[] {
  if (!pulls) return []
  const seen = new Map<string, PullRequest>()
  for (const p of [...pulls.reviewRequested, ...pulls.reviewed, ...pulls.mine]) seen.set(`${p.repo}#${p.number}`, p)
  const s = q.toLowerCase().replace(/^#/, '')
  const num = /^\d+$/.test(s) ? Number(s) : null
  return [...seen.values()]
    .filter((p) =>
      num !== null
        ? p.number === num
        : p.title.toLowerCase().includes(s) || p.repo.toLowerCase().includes(s) || p.headRef.toLowerCase().includes(s),
    )
    .slice(0, 5)
}

type Item =
  | { kind: 'repo'; repo: RepoSummary }
  | { kind: 'pull'; pull: PullRequest }
  | { kind: 'action'; command: Command }
  | { kind: 'commit'; hit: CommitHit }
  | { kind: 'issue'; key: string; issue: JiraIssue | null }
  | { kind: 'code'; hit: CodeHit }

export function GlobalSearch({
  repos,
  pulls,
  onOpenRepo,
  onPick,
  commands = [],
  popup = false,
  onDone,
}: {
  /** Shown in the ⇧U window: focused at once, closes after a choice. */
  popup?: boolean
  onDone?: () => void
  repos: RepoSummary[]
  pulls: PullLists | null
  /** Actions to offer when the query names one (“push git-desk”, “fetch all”). */
  commands?: Command[]
  onOpenRepo: (id: string) => void
  onPick: (hit: CommitHit) => void
}) {
  const [query, setQuery] = useState('')
  const jira = useJiraSettings()
  const [hits, setHits] = useState<CommitHit[]>([])
  const [code, setCode] = useState<CodeHit[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (popup) return
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, [contenteditable]')
      if (((e.metaKey || e.ctrlKey) && e.key === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [popup])

  useEffect(() => {
    const q = query.trim()
    if (!q) return
    let stale = false
    const timer = setTimeout(() => {
      api
        .search(q)
        .then((h) => !stale && setHits(h))
        .catch(() => !stale && setHits([]))
        .finally(() => !stale && setLoading(false))
      api.codeSearch(q).then(
        (h) => !stale && setCode(h),
        () => !stale && setCode([]),
      )
    }, 180)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query])

  const q = query.trim()
  const repoItems: Item[] = q ? matchRepos(repos, q).map((repo) => ({ kind: 'repo', repo })) : []
  const commitItems: Item[] = hits.map((hit) => ({ kind: 'commit', hit }))
  const pullItems: Item[] = q ? matchPulls(pulls, q).map((pull) => ({ kind: 'pull', pull })) : []
  const ticket = TICKET.test(q) ? q.toUpperCase() : null
  const actionItems: Item[] = [
    ...(ticket
      ? [
          {
            kind: 'action' as const,
            command: {
              id: 'ticket',
              label: `Everything about ${ticket}: branches, commits and pull requests`,
              run: () => (location.hash = `#/ticket/${ticket}`),
            },
          },
        ]
      : []),
    ...(q
      ? matchCommands(commands, q)
          .slice(0, 5)
          .map((command) => ({ kind: 'action' as const, command }))
      : []),
  ]
  const issueItems: Item[] = q ? matchIssues(q, jira) : []
  const codeItems: Item[] = q.length >= 3 ? code.map((hit) => ({ kind: 'code', hit })) : []
  const items = [...repoItems, ...pullItems, ...actionItems, ...issueItems, ...commitItems, ...codeItems]
  const current = Math.min(active, Math.max(items.length - 1, 0))

  useEffect(() => {
    document.getElementById(`search-option-${current}`)?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const choose = (item: Item) => {
    if (item.kind === 'repo') onOpenRepo(item.repo.id)
    else if (item.kind === 'pull') location.hash = pullHash(item.pull).slice(1)
    else if (item.kind === 'action') item.command.run()
    else if (item.kind === 'issue') openIssue(item.key)
    else if (item.kind === 'code')
      openFile(item.hit.repoId, item.hit.path, item.hit.line).catch((e) => notify(errorText(e), 'error'))
    else onPick(item.hit)
    setQuery('')
    setHits([])
    input.current?.blur()
    onDone?.()
  }

  return (
    <div className={popup ? 'relative' : 'relative mt-6'}>
      <Search size={18} className="absolute top-[26px] left-4 -translate-y-1/2 text-ink3" />
      <input
        ref={input}
        autoFocus={popup}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setLoading(!!e.target.value.trim())
          if (!e.target.value.trim()) {
            setHits([])
            setCode([])
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            // Empty search: ↓ goes on to the list below.
            if (!q) document.querySelector<HTMLElement>('[data-nav]')?.focus()
            else setActive(Math.min(current + 1, items.length - 1))
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive(Math.max(current - 1, 0))
          }
          if (e.key === 'Enter' && items[current]) choose(items[current])
          if (e.key === 'Escape') {
            setQuery('')
            input.current?.blur()
            onDone?.()
          }
        }}
        placeholder="Search repositories, pull requests and commits, or paste a hash"
        aria-label="Search repositories, pull requests, commits and actions"
        role="combobox"
        aria-expanded={!!q}
        aria-controls="search-results"
        aria-activedescendant={q && items.length ? `search-option-${current}` : undefined}
        aria-autocomplete="list"
        className="h-[52px] w-full rounded-xl border border-line2 bg-surface pr-20 pl-12 text-[15px] outline-none focus:border-acc focus:ring-4 focus:ring-acc/15"
      />
      <span className="absolute top-[26px] right-4 flex -translate-y-1/2 items-center gap-0.5 rounded-md border border-line2 px-1.5 py-0.5 text-[11px] text-ink3">
        {popup ? (
          'Esc'
        ) : (
          <>
            <CommandKey size={11} />K
          </>
        )}
      </span>

      {q && (
        <div
          id="search-results"
          role="listbox"
          aria-label="Search results"
          className="absolute inset-x-0 top-[58px] z-20 max-h-[65vh] overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-xl"
        >
          {repoItems.length > 0 && <Heading>Repositories</Heading>}
          {repoItems.map((item, i) =>
            item.kind === 'repo' ? (
              <Row
                key={item.repo.id}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <FolderGit2 size={15} className="shrink-0 text-ink3" />
                <span className="shrink-0 font-medium">{item.repo.name}</span>
                <RepoStatus repo={item.repo} />
                <BranchName name={item.repo.branch} className="min-w-0 text-ink3" />
                <span className="flex-1" />
                <Hint show={i === current}>
                  Open <ChevronRight size={13} />
                </Hint>
              </Row>
            ) : null,
          )}

          {pullItems.length > 0 && <Heading>Pull requests</Heading>}
          {pullItems.map((item, k) => {
            if (item.kind !== 'pull') return null
            const i = repoItems.length + k
            const p = item.pull
            return (
              <Row
                key={`${p.repo}#${p.number}`}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <GitPullRequest size={15} className="shrink-0 text-add" />
                <span className="min-w-0 flex-1 truncate">{p.title}</span>
                <span className="shrink-0 font-mono text-[12px] text-ink3">
                  {p.repo.split('/')[1]}#{p.number}
                </span>
                <Hint show={i === current}>
                  Open <ChevronRight size={13} />
                </Hint>
              </Row>
            )
          })}

          {actionItems.length > 0 && <Heading>Actions</Heading>}
          {actionItems.map((item, k) => {
            if (item.kind !== 'action') return null
            const i = repoItems.length + pullItems.length + k
            return (
              <Row
                key={item.command.id}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <Zap size={15} className="shrink-0 text-ink3" />
                <span className="min-w-0 flex-1 truncate">{item.command.label}</span>
                {item.command.hint && <span className="shrink-0 text-[12px] text-ink3">{item.command.hint}</span>}
                <Hint show={i === current}>
                  Run <ChevronRight size={13} />
                </Hint>
              </Row>
            )
          })}

          {issueItems.length > 0 && <Heading>Tickets</Heading>}
          {issueItems.map((item, k) => {
            if (item.kind !== 'issue') return null
            const i = repoItems.length + pullItems.length + actionItems.length + k
            return (
              <Row
                key={item.key}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <Ticket size={15} className="shrink-0 text-acc" />
                <span className="shrink-0 font-mono text-[12px] text-ink2" data-no-translate>
                  {item.key}
                </span>
                <IssueLine issueKey={item.key} />
                <Hint show={i === current}>
                  Open <ChevronRight size={13} />
                </Hint>
              </Row>
            )
          })}

          <Heading>
            Commits
            {loading && <Loader2 size={12} className="animate-spin" />}
          </Heading>
          {!loading && !commitItems.length && (
            <div className="px-4 pb-3 text-[13px] text-ink2">No commit matches “{q}”.</div>
          )}
          {commitItems.map((item, k) => {
            if (item.kind !== 'commit') return null
            const i = repoItems.length + pullItems.length + actionItems.length + issueItems.length + k
            const h = item.hit
            return (
              <Row
                key={h.repoId + h.commit.hash}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <span className="w-16 shrink-0 font-mono text-[12px] text-acc">{short(h.commit.hash)}</span>
                <span className="min-w-0 flex-1 truncate">{h.commit.message}</span>
                <span className="hidden shrink-0 text-[12px] text-ink3 sm:inline">{ago(h.commit.date)}</span>
                <span className="shrink-0 rounded bg-sunken px-1.5 py-px text-[12px] text-ink2">{h.repoName}</span>
                <Hint show={i === current}>
                  <GitBranch size={13} /> Branch
                </Hint>
              </Row>
            )
          })}

          {codeItems.length > 0 && <Heading>In the code</Heading>}
          {codeItems.map((item, k) => {
            if (item.kind !== 'code') return null
            const i = items.length - codeItems.length + k
            const h = item.hit
            return (
              <Row
                key={`${h.repoId}:${h.path}:${h.line}`}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-mono text-[12px] text-ink2">{`${h.path}:${h.line}`}</span>
                  <span className="truncate font-mono text-[12px]">{h.text}</span>
                </span>
                <span className="shrink-0 rounded bg-sunken px-1.5 py-px text-[12px] text-ink2">{h.repoName}</span>
                <Hint show={i === current}>
                  Open <ChevronRight size={13} />
                </Hint>
              </Row>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-2 px-4 pt-2 pb-1 text-[11px] font-medium text-ink3">{children}</div>
}

function Row({
  active,
  i,
  onHover,
  onClick,
  children,
}: {
  active: boolean
  i: number
  onHover: () => void
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      id={`search-option-${i}`}
      role="option"
      aria-selected={active}
      tabIndex={-1}
      onMouseEnter={onHover}
      onClick={onClick}
      className={cx('flex w-full min-w-0 items-center gap-3 px-4 py-2.5 text-left', active && 'bg-acc-soft')}
    >
      {children}
    </button>
  )
}

function Hint({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cx(
        'hidden w-16 shrink-0 items-center justify-end gap-1 text-[12px] text-acc sm:flex',
        show ? 'visible' : 'invisible',
      )}
    >
      {children}
    </span>
  )
}
