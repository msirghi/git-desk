// The bar of open repositories and pull requests. ⇧1…⇧9 open a tab by its place,
// ⇧← ⇧→ the previous or next one, ⇧W closes the one you are on, ⇧⌫ the start page.
import { FolderGit2, GitPullRequest, Home, X } from 'lucide-react'
import { useEffect } from 'react'
import { cx } from '../lib/format'
import { closeTab, currentTab, pruneTabs, useTabs, type Tab } from '../lib/tabs'
import type { Desk } from '../useDesk'

export function TabBar({ desk }: { desk: Desk }) {
  const tabs = useTabs()
  const here = currentTab()
  useEffect(() => {
    if (desk.repos) pruneTabs(desk.repos.map((r) => r.id))
  }, [desk.repos])
  if (!tabs.length) return null

  const label = (t: Tab) => {
    if (t.key.startsWith('repo:')) return desk.repos?.find((r) => r.id === t.key.slice(5))?.name ?? 'Repository'
    const [, , name, n] = t.key.slice(5).split('/')
    return `${name} #${n}`
  }

  return (
    <nav
      aria-label="Open tabs"
      className="thin-scroll sticky top-0 z-30 flex items-center gap-1 overflow-x-auto border-b border-line bg-bg/95 px-3 py-1.5 backdrop-blur"
    >
      <a
        href="#/"
        title="Start page (⇧⌫)"
        className={cx(
          'flex h-7 shrink-0 items-center rounded-md px-2 text-ink3 hover:bg-sunken hover:text-ink',
          !here && 'bg-sunken text-ink',
        )}
      >
        <Home size={14} />
      </a>
      {tabs.map((t, i) => {
        const active = t.key === here
        const Icon = t.key.startsWith('repo:') ? FolderGit2 : GitPullRequest
        return (
          <div
            key={t.key}
            className={cx(
              'group flex h-7 max-w-[16rem] shrink-0 items-center rounded-md border text-[12px]',
              active
                ? 'border-line2 bg-surface text-ink'
                : 'border-transparent text-ink2 hover:bg-sunken hover:text-ink',
            )}
            onAuxClick={(e) => {
              if (e.button === 1) closeTab(t.key)
            }}
          >
            <a
              href={t.hash}
              aria-current={active ? 'page' : undefined}
              title={i < 9 ? `${label(t)} (⇧${i + 1})` : label(t)}
              className="flex min-w-0 items-center gap-1.5 py-1 pr-1 pl-2"
            >
              <Icon size={13} className="shrink-0 text-ink3" />
              <span className="truncate" data-no-translate>
                {label(t)}
              </span>
            </a>
            <button
              onClick={() => closeTab(t.key)}
              title="Close this tab (⇧W)"
              className={cx(
                'mr-0.5 rounded p-0.5 text-ink3 hover:bg-sunken hover:text-ink',
                !active && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
              )}
            >
              <X size={12} />
            </button>
          </div>
        )
      })}
    </nav>
  )
}
