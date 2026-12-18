// Right-click a project anywhere (the sidebar, the start page, open tabs, a switcher) to
// open it straight on one of its tabs, or to hide it from the start page and the sidebar.
// A menu at the pointer; ↑ ↓ and Enter work too.
import { Eye, EyeOff } from 'lucide-react'
import type { RepoSummary } from '../../../../../shared/types/index.ts'
import { cx } from '../../../../lib/format'
import { setRepoHidden, useHiddenRepos } from '../../../../lib/hiddenRepos'
import { useContextMenu } from '../../../../lib/useContextMenu'
import { REPO_TAB_GROUPS, REPO_TAB_ICON, REPO_TAB_LABEL, type RepoTab } from '../../../../lib/repoTabs'
import { MENU_ITEM, MenuLine } from '../../../../ui/MenuButton'

const W = 208

export function RepoContextMenu({ repos }: { repos: RepoSummary[] | null }) {
  const hidden = useHiddenRepos()
  const { at, box, close } = useContextMenu((target) => {
    const link = target.closest<HTMLAnchorElement>('a[href*="#/repo/"]')
    const id = link && /#\/repo\/([0-9a-f]{10})/.exec(link.getAttribute('href') ?? '')?.[1]
    return id && repos?.some((r) => r.id === id) ? id : null
  })

  if (!at) return null
  const repo = repos?.find((r) => r.id === at.value)
  if (!repo) return null
  const isHidden = hidden.includes(repo.id)
  const open = (t: RepoTab) => {
    close()
    location.hash = `/repo/${repo.id}?tab=${t}`
  }
  return (
    <div
      ref={box}
      role="menu"
      aria-label={`Open ${repo.name} on a tab`}
      style={{ width: W }}
      className="fixed top-0 left-0 z-[60] rounded-lg border border-line bg-surface p-1 shadow-xl"
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="truncate px-2.5 pt-1 pb-1.5 text-[11px] font-semibold tracking-wide text-ink3 uppercase">
        {repo.name}
      </p>
      {REPO_TAB_GROUPS.map((group, g) => (
        <div key={g}>
          {g > 0 && <MenuLine />}
          {group.map((t) => {
            const Icon = REPO_TAB_ICON[t]
            return (
              <button key={t} role="menuitem" onClick={() => open(t)} className={cx(MENU_ITEM, 'focus:bg-sunken')}>
                <Icon size={14} />
                <span className="flex-1">{REPO_TAB_LABEL[t]}</span>
                {t === 'changes' && repo.changed > 0 && (
                  <span className="text-[11px] text-warn tabular-nums">{repo.changed}</span>
                )}
              </button>
            )
          })}
        </div>
      ))}
      <MenuLine />
      <button
        role="menuitem"
        onClick={() => {
          close()
          setRepoHidden(repo.id, !isHidden)
        }}
        className={cx(MENU_ITEM, 'focus:bg-sunken')}
      >
        {isHidden ? <Eye size={14} /> : <EyeOff size={14} />}
        <span className="flex-1">{isHidden ? 'Show again' : 'Hide'}</span>
      </button>
    </div>
  )
}
