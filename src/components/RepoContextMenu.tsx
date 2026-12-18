// Right-click a project anywhere (the sidebar, the start page, open tabs, a switcher) to
// open it straight on one of its tabs. A menu at the pointer; ↑ ↓ and Enter work too.
import { useEffect, useRef, useState } from 'react'
import type { RepoSummary } from '../../shared/types.ts'
import { cx } from '../lib/format'
import { REPO_TABS, REPO_TAB_GROUPS, REPO_TAB_ICON, REPO_TAB_LABEL, type RepoTab } from '../lib/repoTabs'
import { MENU_ITEM, MenuLine } from './MenuButton'

const W = 208

export function RepoContextMenu({ repos }: { repos: RepoSummary[] | null }) {
  const [at, setAt] = useState<{ id: string; x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const reposRef = useRef(repos)
  useEffect(() => {
    reposRef.current = repos
  })

  useEffect(() => {
    const onMenu = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href*="#/repo/"]')
      const id = link && /#\/repo\/([0-9a-f]{10})/.exec(link.getAttribute('href') ?? '')?.[1]
      if (!id || !reposRef.current?.some((r) => r.id === id)) return
      e.preventDefault()
      setAt({ id, x: e.clientX, y: e.clientY })
    }
    document.addEventListener('contextmenu', onMenu)
    return () => document.removeEventListener('contextmenu', onMenu)
  }, [])

  useEffect(() => {
    if (!at) return
    const close = () => setAt(null)
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close()
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const items = [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
      const i = items.indexOf(document.activeElement as HTMLElement)
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key, true)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    document.addEventListener('scroll', close, true)
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      document.removeEventListener('scroll', close, true)
    }
  }, [at])

  if (!at) return null
  const repo = repos?.find((r) => r.id === at.id)
  if (!repo) return null
  const open = (t: RepoTab) => {
    setAt(null)
    location.hash = `/repo/${repo.id}?tab=${t}`
  }
  // the menu stays on screen: it opens up or to the left near an edge
  const h = 36 + REPO_TABS.length * 30 + 10
  const left = Math.min(at.x, window.innerWidth - W - 8)
  const top = at.y + h > window.innerHeight - 8 ? Math.max(8, at.y - h) : at.y
  return (
    <div
      ref={box}
      role="menu"
      aria-label={`Open ${repo.name} on a tab`}
      style={{ left, top, width: W }}
      className="fixed z-[60] rounded-lg border border-line bg-surface p-1 shadow-xl"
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
    </div>
  )
}
