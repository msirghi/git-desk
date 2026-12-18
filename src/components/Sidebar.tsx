// The sidebar, on screens wide enough for it: what you have open (the tabs: ⇧1…9, ⇧W, ⌃Tab
// work on this list), the sections, and every repository, worktrees folded under their own.
// Narrow screens keep the tab bar at the top instead.
import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  CircleDot,
  FolderGit2,
  GitPullRequest,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Search,
  Settings,
  X,
} from 'lucide-react'
import type { PullRequest, RepoSummary } from '../../shared/types.ts'
import { useAllDeployments } from '../lib/deployments'
import { favoritesFirst, useFavorites } from '../lib/favorites'
import { cx } from '../lib/format'
import { useHiddenRepos } from '../lib/hiddenRepos'
import { closeTab, currentTab, tabLabel, useTabs, type Tab } from '../lib/tabs'
import type { Desk } from '../useDesk'
import { setSidebarNarrow, useSidebarNarrow } from '../lib/sidebarNarrow'
import { keys } from '../lib/keyLabel'
import { useDeskContext } from '../app/DeskContext'

const FOLDED = 'git-desk:sidebar-open-groups'
const REPOS_OPEN = 'git-desk:sidebar-repos-open'

const item = 'flex h-7 min-w-0 items-center gap-2 rounded-md px-2 text-[13px] text-ink2 hover:bg-sunken hover:text-ink'
const here = 'bg-sunken text-ink'

/** A repository tab says which part of it is open, when that is not the first one. */
function partOf(hash: string): string | null {
  const t = new URLSearchParams(hash.split('?')[1] ?? '').get('tab')
  return t ? t[0].toUpperCase() + t.slice(1) : null
}

function pullOf(t: Tab, desk: Desk): PullRequest | undefined {
  const [host, owner, name, n] = t.key.slice(5).split('/')
  const p = desk.pulls
  if (!p) return undefined
  return [...p.mine, ...p.reviewRequested, ...p.reviewed].find(
    (x) => x.host === host && x.repo === `${owner}/${name}` && x.number === Number(n),
  )
}

function OpenItem({ t, i }: { t: Tab; i: number }) {
  const desk = useDeskContext()
  const active = t.key === currentTab()
  const repo = t.key.startsWith('repo:')
  const name = tabLabel(t, desk.repos)
  const detail = repo ? partOf(t.hash) : pullOf(t, desk)?.title
  const Icon = repo ? FolderGit2 : GitPullRequest
  return (
    <li
      className={cx('group relative', item, 'pr-1', active && here)}
      onAuxClick={(e) => {
        if (e.button === 1) closeTab(t.key)
      }}
    >
      <a
        href={t.hash}
        aria-current={active ? 'page' : undefined}
        title={`${name}${detail ? ` · ${detail}` : ''}${i < 9 ? ` (⇧${i + 1})` : ''}`}
        className="flex min-w-0 flex-1 items-center gap-2 after:absolute after:inset-0 after:rounded-md"
      >
        <Icon size={14} className="shrink-0 text-ink3" />
        <span className="truncate" data-no-translate>
          {name}
          {detail && <span className="text-ink3"> · {detail}</span>}
        </span>
      </a>
      {i < 9 && (
        <span
          aria-hidden
          className={cx('shrink-0 font-mono text-[10px] text-ink3 group-hover:hidden', active && 'hidden')}
        >
          {keys(`⇧${i + 1}`)}
        </span>
      )}
      <button
        onClick={() => closeTab(t.key)}
        title="Close (⇧W)"
        aria-label={`Close ${name}`}
        className={cx(
          'relative z-10 shrink-0 rounded p-0.5 text-ink3 hover:bg-line hover:text-ink',
          !active && 'hidden group-hover:block focus-visible:block',
        )}
      >
        <X size={12} />
      </button>
    </li>
  )
}

function RepoItem({
  r,
  active,
  sub,
  open,
  onToggle,
}: {
  r: RepoSummary
  active: boolean
  sub?: boolean
  open?: boolean
  onToggle?: () => void
}) {
  const dot = r.error ? 'bg-del' : r.changed ? 'bg-warn' : r.behind || r.ahead ? 'bg-acc' : 'bg-add'
  const state = r.error
    ? "can't read"
    : r.changed
      ? `${r.changed} uncommitted ${r.changed === 1 ? 'file' : 'files'}`
      : r.behind
        ? `${r.behind} to pull`
        : r.ahead
          ? `${r.ahead} to push`
          : 'up to date'
  return (
    <div className={cx('relative', item, sub && 'h-6 text-[12px]', active && here)}>
      <span aria-hidden className={cx('size-1.5 shrink-0 rounded-full', dot)} />
      <a
        href={`#/repo/${r.id}`}
        aria-current={active ? 'page' : undefined}
        title={`${r.name}: ${r.branch}, ${state}`}
        className="min-w-0 flex-1 truncate after:absolute after:inset-0 after:rounded-md"
        data-no-translate
      >
        {r.name}
      </a>
      {r.changed > 0 ? (
        <span className="shrink-0 text-[11px] text-warn tabular-nums">{r.changed}</span>
      ) : (
        !sub && <span className="max-w-[5rem] shrink-0 truncate font-mono text-[11px] text-ink3">{r.branch}</span>
      )}
      {onToggle && (
        <button
          onClick={onToggle}
          aria-expanded={open}
          title={open ? 'Hide the worktrees' : 'Show the worktrees'}
          className="relative z-10 -mr-1 inline-flex shrink-0 items-center rounded px-0.5 text-[11px] text-ink3 hover:bg-line hover:text-ink"
        >
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
      )}
    </div>
  )
}

export function Sidebar({ onSearch }: { onSearch: () => void }) {
  const desk = useDeskContext()
  const tabs = useTabs()
  const favs = useFavorites()
  const deploys = useAllDeployments()
  const [shown, setShown] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(FOLDED) ?? '[]') as string[]
    } catch {
      return []
    }
  })
  const toggle = (id: string) => {
    const next = shown.includes(id) ? shown.filter((x) => x !== id) : [...shown, id]
    setShown(next)
    localStorage.setItem(FOLDED, JSON.stringify(next))
  }

  const [reposOpen, setReposOpen] = useState(() => localStorage.getItem(REPOS_OPEN) !== 'false')
  const toggleRepos = () => {
    setReposOpen(!reposOpen)
    localStorage.setItem(REPOS_OPEN, String(!reposOpen))
  }
  const hidden = useHiddenRepos()
  const [showHidden, setShowHidden] = useState(false)

  const hash = location.hash
  const repoHere = /^#\/repo\/(\w+)/.exec(hash)?.[1]
  // repositories you hid stay out, unless you open one or ask to see them
  const all = (desk.repos ?? []).filter((r) => showHidden || !hidden.includes(r.id) || r.id === repoHere)
  const hiddenCount = (desk.repos ?? []).filter((r) => hidden.includes(r.id)).length
  const ids = new Set(all.map((r) => r.id))
  // a worktree folds under its repository when that one is listed too
  const under = (r: RepoSummary) => (r.worktreeOf && ids.has(r.worktreeOf) ? r.worktreeOf : null)
  const top = favoritesFirst(
    all.filter((r) => !under(r)),
    favs,
  )
  const worktrees = (id: string) => all.filter((r) => under(r) === id)
  const waiting = desk.pulls?.reviewRequested.length ?? 0
  const failed = deploys?.some((r) => r.envs.some((e) => e.latest?.state === 'failure')) ?? false
  const section = (test: (h: string) => boolean) => cx(item, test(hash) && here)
  const narrow = useSidebarNarrow()

  if (narrow)
    return (
      <NarrowNav
        tabs={tabs}
        repos={top}
        hash={hash}
        repoHere={repoHere}
        waiting={waiting}
        failed={failed}
        onSearch={onSearch}
      />
    )

  return (
    <nav
      aria-label="Reef"
      className="thin-scroll fixed inset-y-0 left-0 z-30 hidden w-[var(--side-w)] flex-col gap-0.5 overflow-y-auto border-r border-line bg-bg px-2.5 py-3 md:flex"
    >
      {tabs.length > 0 && (
        <>
          <h2 className="mx-2 mb-1 flex items-center justify-between text-[11px] font-semibold tracking-wide text-ink3 uppercase">
            Open <span className="font-mono text-[10px] font-normal tracking-normal normal-case">{keys('⇧1…9')}</span>
          </h2>
          <ul aria-label="Open" className="flex flex-col gap-0.5">
            {tabs.map((t, i) => (
              <OpenItem key={t.key} t={t} i={i} />
            ))}
          </ul>
          <div className="mx-2 my-2.5 h-px bg-line" />
        </>
      )}

      <a href="#/" className={section((h) => h === '' || h === '#' || h === '#/')} title="Start page (⇧⌫)">
        <Home size={15} className="shrink-0" /> Home
      </a>
      <a
        href="#/pulls"
        className={section((h) => h.startsWith('#/pulls'))}
        title="Pull requests that involve you (g p)"
      >
        <GitPullRequest size={15} className="shrink-0" /> Pull requests
        {waiting > 0 && (
          <span
            className="ml-auto rounded-full bg-acc-soft px-1.5 text-[11px] font-medium text-acc tabular-nums"
            title={`${waiting} waiting on your review`}
          >
            {waiting}
          </span>
        )}
      </a>
      <a href="#/issues" className={section((h) => h === '#/issues')} title="Issues assigned to you (g i)">
        <CircleDot size={15} className="shrink-0" /> Issues
      </a>
      <a
        href="#/deployments"
        className={section((h) => h.startsWith('#/deployments'))}
        title="What is deployed where (g d)"
      >
        <Rocket size={15} className="shrink-0" /> Deployments
        {failed && (
          <span
            className="ml-auto size-1.5 rounded-full bg-del"
            title="A deployment failed"
            aria-label="A deployment failed"
          />
        )}
      </a>

      <h2 className="mt-4 mb-1">
        <button
          onClick={toggleRepos}
          aria-expanded={reposOpen}
          title={reposOpen ? 'Fold the repositories away' : 'Show the repositories'}
          className="flex w-full items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide text-ink3 uppercase hover:bg-sunken hover:text-ink2"
        >
          {reposOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          Repositories
          {!reposOpen && desk.repos && (
            <span className="ml-auto font-normal tracking-normal tabular-nums">{all.length}</span>
          )}
        </button>
      </h2>
      {reposOpen && (
        <>
          <ul aria-label="Repositories" className="flex flex-col gap-0.5">
            {top.map((r) => {
              const wt = worktrees(r.id)
              const open = shown.includes(r.id) || wt.some((w) => w.id === repoHere)
              return (
                <li key={r.id} className="flex flex-col gap-0.5">
                  <RepoItem
                    r={r}
                    active={r.id === repoHere}
                    open={open}
                    onToggle={wt.length ? () => toggle(r.id) : undefined}
                  />
                  {wt.length > 0 && !open && (
                    <span className="-mt-0.5 mb-0.5 ml-[1.375rem] text-[11px] text-ink3">+{wt.length} worktrees</span>
                  )}
                  {wt.length > 0 && open && (
                    <ul
                      aria-label={`Worktrees of ${r.name}`}
                      className="ml-3 flex flex-col gap-0.5 border-l border-line pl-1.5"
                    >
                      {wt.map((w) => (
                        <li key={w.id}>
                          <RepoItem r={w} sub active={w.id === repoHere} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
            {!desk.repos &&
              Array.from({ length: 5 }, (_, i) => (
                <li
                  key={i}
                  className="mx-2 my-1.5 h-3 animate-pulse rounded bg-sunken"
                  style={{ width: `${70 - i * 8}%` }}
                />
              ))}
          </ul>
          {hiddenCount > 0 && (
            <button
              onClick={() => setShowHidden(!showHidden)}
              className="mx-2 mt-1 self-start text-[11px] text-ink3 hover:text-ink2"
            >
              {showHidden ? 'Leave the hidden ones out' : `${hiddenCount} hidden · show`}
            </button>
          )}
        </>
      )}

      <div className="flex-1" />
      <div className="mt-3 flex items-center gap-1">
        <button
          onClick={onSearch}
          title="Search repositories, pull requests, commits and actions (⇧U)"
          className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2 text-[12px] text-ink3 hover:border-line2 hover:text-ink2"
        >
          <Search size={13} /> Search
          <span className="ml-auto font-mono text-[11px]">{keys('⇧U')}</span>
        </button>
        <button
          onClick={() => setSidebarNarrow(true)}
          title="Narrow the sidebar to icons"
          aria-label="Narrow the sidebar to icons"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>
      <a
        href="#/settings"
        className={cx(
          section((h) => h === '#/settings'),
          'mt-1',
        )}
        title="Settings (g s)"
      >
        <Settings size={15} className="shrink-0" /> Settings
      </a>
    </nav>
  )
}

/** Two letters for a repository in the narrow sidebar: "git-desk" → "GD", "odysseus" → "OD". */
function initials(name: string): string {
  const words = name.split(/[^a-zA-Z0-9]+/).filter(Boolean)
  const two = words.length > 1 ? words[0][0] + words[1][0] : name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2)
  return two.toUpperCase()
}

const rail = 'relative grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink3 hover:bg-sunken hover:text-ink'

/** The sidebar narrowed to icons: open tabs, the sections, repositories as initials. */
function NarrowNav({
  tabs,
  repos,
  hash,
  repoHere,
  waiting,
  failed,
  onSearch,
}: {
  tabs: Tab[]
  repos: RepoSummary[]
  hash: string
  repoHere: string | undefined
  waiting: number
  failed: boolean
  onSearch: () => void
}) {
  const desk = useDeskContext()
  const at = (on: boolean) => cx(rail, on && 'bg-sunken text-ink')
  const link = (href: string, on: boolean, label: string, icon: React.ReactNode, badge?: React.ReactNode) => (
    <a href={href} className={at(on)} title={label} aria-label={label} aria-current={on ? 'page' : undefined}>
      {icon}
      {badge}
    </a>
  )
  return (
    <nav
      aria-label="Reef"
      className="no-scrollbar fixed inset-y-0 left-0 z-30 hidden w-[var(--side-w)] flex-col items-center gap-0.5 overflow-y-auto border-r border-line bg-bg py-3 md:flex"
    >
      {tabs.length > 0 && (
        <>
          <ul aria-label="Open" className="flex flex-col items-center gap-0.5">
            {tabs.map((t, i) => {
              const active = t.key === currentTab()
              const repo = t.key.startsWith('repo:')
              const name = tabLabel(t, desk.repos)
              const label = `${name}${i < 9 ? ` (⇧${i + 1})` : ''}`
              return (
                <li key={t.key}>
                  <a
                    href={t.hash}
                    title={label}
                    aria-label={label}
                    data-tip-info
                    aria-current={active ? 'page' : undefined}
                    className={cx(at(active), 'text-[10px] font-semibold')}
                  >
                    {repo ? <span aria-hidden>{initials(name)}</span> : <GitPullRequest size={15} />}
                  </a>
                </li>
              )
            })}
          </ul>
          <div className="my-2 h-px w-6 bg-line" />
        </>
      )}
      {link('#/', hash === '' || hash === '#' || hash === '#/', 'Start page (⇧⌫)', <Home size={16} />)}
      {link(
        '#/pulls',
        hash.startsWith('#/pulls'),
        waiting ? `Pull requests: ${waiting} waiting on your review` : 'Pull requests (g p)',
        <GitPullRequest size={16} />,
        waiting > 0 && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-acc" />,
      )}
      {link('#/issues', hash === '#/issues', 'Issues (g i)', <CircleDot size={16} />)}
      {link(
        '#/deployments',
        hash.startsWith('#/deployments'),
        failed ? 'Deployments: one failed' : 'Deployments (g d)',
        <Rocket size={16} />,
        failed && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-del" />,
      )}
      <div className="my-2 h-px w-6 bg-line" />
      <ul aria-label="Repositories" className="flex flex-col items-center gap-0.5">
        {repos.map((r) => {
          const dot = r.error ? 'bg-del' : r.changed ? 'bg-warn' : r.behind || r.ahead ? 'bg-acc' : 'bg-add'
          const label = `${r.name}: ${r.branch}${r.changed ? `, ${r.changed} uncommitted` : ''}`
          return (
            <li key={r.id}>
              <a
                href={`#/repo/${r.id}`}
                title={label}
                aria-label={label}
                data-tip-info
                aria-current={r.id === repoHere ? 'page' : undefined}
                className={cx(at(r.id === repoHere), 'text-[10px] font-semibold')}
              >
                <span aria-hidden>{initials(r.name)}</span>
                <span aria-hidden className={cx('absolute right-1 bottom-1 size-1.5 rounded-full', dot)} />
              </a>
            </li>
          )
        })}
      </ul>
      <div className="flex-1" />
      <button onClick={onSearch} className={cx(rail, 'mt-3')} title="Search (⇧U)" aria-label="Search">
        <Search size={16} />
      </button>
      {link('#/settings', hash === '#/settings', 'Settings (g s)', <Settings size={16} />)}
      <button
        onClick={() => setSidebarNarrow(false)}
        className={rail}
        title="Widen the sidebar"
        aria-label="Widen the sidebar"
      >
        <PanelLeftOpen size={16} />
      </button>
    </nav>
  )
}
