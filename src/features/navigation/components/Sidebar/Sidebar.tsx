import {
  ChevronDown,
  ChevronRight,
  CircleDot,
  GitPullRequest,
  Home,
  PanelLeftClose,
  Rocket,
  Search,
  Settings,
} from 'lucide-react'

import { cx } from '../../../../lib/format'
import { keys } from '../../../../lib/keyLabel'
import { setSidebarNarrow } from '../../../../lib/sidebarNarrow'

import { NarrowNav } from './NarrowNav'
import { OpenItem } from './OpenItem'
import { RepoItem } from './RepoItem'
import { useSidebar } from './useSidebar'

interface SidebarProps {
  onSearch: () => void
}

export function Sidebar({ onSearch }: SidebarProps) {
  const {
    tabs,
    shown,
    toggle,
    reposOpen,
    toggleRepos,
    showHidden,
    setShowHidden,
    hash,
    repoHere,
    all,
    hiddenCount,
    top,
    worktrees,
    waiting,
    failed,
    section,
    narrow,
    hasRepos,
  } = useSidebar()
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
          {!reposOpen && hasRepos && (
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
            {!hasRepos &&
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
          title="Search repositories, pull requests, commits and actions (⌘U)"
          className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2 text-[12px] text-ink3 hover:border-line2 hover:text-ink2"
        >
          <Search size={13} /> Search
          <span className="ml-auto font-mono text-[11px]">{keys('⌘U')}</span>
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
