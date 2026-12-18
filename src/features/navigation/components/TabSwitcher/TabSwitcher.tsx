// ⌃Tab, as in JetBrains IDEs: hold Control and press Tab to see the open tabs, the most
// recently used first; Tab (⇧Tab back, or the arrows) moves, letting go of Control opens
// the one picked. Esc cancels. ⌥Tab does the same where the browser keeps ⌃Tab for itself.
import { useEffect, useRef, useState } from 'react'
import { FolderGit2, GitPullRequest, Home } from 'lucide-react'
import { cx } from '../../../../lib/format'
import { currentTab, recentTabs, tabLabel, type Tab } from '../../../../lib/tabs'
import { useDeskContext } from '../../../../app/DeskContext'

const HOME: Tab = { key: 'home', hash: '#/' }

export function TabSwitcher() {
  const desk = useDeskContext()
  const [list, setList] = useState<Tab[] | null>(null)
  const [at, setAt] = useState(0)
  const state = useRef({ list: null as Tab[] | null, at: 0, mod: '' })

  useEffect(() => {
    const show = (l: Tab[] | null, i: number) => {
      state.current.list = l
      state.current.at = i
      setList(l)
      setAt(i)
    }
    const commit = () => {
      const { list: l, at: i } = state.current
      if (!l) return
      show(null, 0)
      const t = l[i]
      if (t) location.hash = t.hash.slice(1)
    }
    const onDown = (e: KeyboardEvent) => {
      const s = state.current
      if (e.key === 'Tab' && !e.metaKey && (e.ctrlKey || e.altKey)) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!s.list) {
          const l = [...recentTabs(), HOME]
          if (l.length < 2) return
          s.mod = e.ctrlKey ? 'Control' : 'Alt'
          // you are on the first one: start on the one before it
          const here = currentTab() ?? 'home'
          const start = l[0].key === here ? 1 : 0
          show(l, e.shiftKey ? (start - 1 + l.length) % l.length : start)
        } else show(s.list, (s.at + (e.shiftKey ? -1 : 1) + s.list.length) % s.list.length)
        return
      }
      if (!s.list) return
      if (e.key === 'Escape') show(null, 0)
      else if (e.key === 'ArrowDown') show(s.list, (s.at + 1) % s.list.length)
      else if (e.key === 'ArrowUp') show(s.list, (s.at - 1 + s.list.length) % s.list.length)
      else if (e.key === 'Enter') commit()
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    const held = (e: KeyboardEvent | MouseEvent) => (state.current.mod === 'Control' ? e.ctrlKey : e.altKey)
    const onUp = (e: KeyboardEvent) => {
      if (state.current.list && (e.key === state.current.mod || !held(e))) commit()
    }
    // a key-up the system kept: the next move of the mouse shows the key is up
    const onMove = (e: MouseEvent) => {
      if (state.current.list && !held(e)) commit()
    }
    const cancel = () => state.current.list && show(null, 0)
    window.addEventListener('keydown', onDown, true)
    window.addEventListener('keyup', onUp, true)
    window.addEventListener('mousemove', onMove, true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', onDown, true)
      window.removeEventListener('keyup', onUp, true)
      window.removeEventListener('mousemove', onMove, true)
      window.removeEventListener('blur', cancel)
    }
  }, [])

  if (!list) return null
  const here = currentTab() ?? 'home'
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/20 p-4" onMouseDown={() => setList(null)}>
      <div
        role="listbox"
        aria-label="Switch tab"
        className="w-[min(26rem,92vw)] rounded-xl border border-line bg-surface py-2 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <p className="px-3 pb-1.5 text-[11px] text-ink3">Open tabs · recent first</p>
        <ul>
          {list.map((t, i) => {
            const Icon = t.key === 'home' ? Home : t.key.startsWith('repo:') ? FolderGit2 : GitPullRequest
            return (
              <li
                key={t.key}
                role="option"
                aria-selected={i === at}
                onMouseEnter={() => {
                  state.current.at = i
                  setAt(i)
                }}
                onClick={() => {
                  state.current.list = null
                  setList(null)
                  location.hash = t.hash.slice(1)
                }}
                className={cx(
                  'mx-1.5 flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px]',
                  i === at ? 'bg-acc text-white' : 'text-ink',
                )}
              >
                <Icon size={14} className={i === at ? 'text-white' : 'text-ink3'} />
                <span className="min-w-0 flex-1 truncate">
                  {t.key === 'home' ? 'Start page' : tabLabel(t, desk.repos)}
                </span>
                {t.key === here && (
                  <span className={cx('text-[11px]', i === at ? 'text-white/80' : 'text-ink3')}>here</span>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
