import { CircleDot, GitPullRequest, Home, PanelLeftOpen, Rocket, Search, Settings } from 'lucide-react'

import type { RepoSummary } from '../../../../../../shared/types.ts'

import { useDeskContext } from '../../../../../app/DeskContext'
import { cx } from '../../../../../lib/format'
import { setSidebarNarrow } from '../../../../../lib/sidebarNarrow'
import { currentTab, tabLabel, type Tab } from '../../../../../lib/tabs'

/** Two letters for a repository in the narrow sidebar: "git-desk" → "GD", "odysseus" → "OD". */
function initials(name: string): string {
  const words = name.split(/[^a-zA-Z0-9]+/).filter(Boolean)
  const two = words.length > 1 ? words[0][0] + words[1][0] : name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2)
  return two.toUpperCase()
}

const rail = 'relative grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink3 hover:bg-sunken hover:text-ink'

/** The sidebar narrowed to icons: open tabs, the sections, repositories as initials. */
interface NarrowNavProps {
  tabs: Tab[]
  repos: RepoSummary[]
  hash: string
  repoHere: string | undefined
  waiting: number
  failed: boolean
  onSearch: () => void
}

export function NarrowNav({ tabs, repos, hash, repoHere, waiting, failed, onSearch }: NarrowNavProps) {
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
