// The terminal panel at the bottom of a repository's page: tabs of shells that run in its
// folder, and in a tab, terminals side by side or stacked, with borders you drag.
// Ctrl+` shows or hides it, ⌘\ splits. The shells live in Reef, not in the page: hide
// the panel, go to another repository or reload, and they are still there when you come
// back. They end when you close them, type `exit`, or Reef stops.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Columns2, Maximize2, Minimize2, Plus, Rows2, SquareTerminal, X } from 'lucide-react'
import type { RepoSummary, TerminalInfo } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { useAsk } from '../../lib/commands'
import { uiScale } from '../../lib/appearance'
import { cx } from '../../lib/format'
import {
  addTab,
  flip,
  loadLayout,
  reconcile,
  removePane,
  resizePanes,
  saveLayout,
  setEven,
  split,
  type Group,
  type Layout,
} from '../../lib/terminalLayout'
import { TerminalView } from './TerminalView'
import { dropTerminal } from './liveTerminal'
import { asBool, asNumber, readStored, writeStored } from '../../lib/storage'

const OPEN_KEY = 'git-desk:terminal-open'
const HEIGHT_KEY = 'git-desk:terminal-height'
/** The panel's bar alone (h-9 and its border). */
const BAR_H = 37
const MIN_HEIGHT = 140
/** The smallest a pane gets when you drag a border, in pixels. */
const MIN_PANE = 120
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
const SPLIT_KEY = isMac ? '⌘\\' : 'Ctrl+Shift+\\'
const maxHeight = () => Math.round((window.innerHeight * 0.85) / (uiScale() / 100))
const clampHeight = (h: number) => Math.max(MIN_HEIGHT, Math.min(maxHeight(), Math.round(h)))

const iconButton =
  'grid size-7 shrink-0 place-items-center rounded-md text-ink2 hover:bg-sunken hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent'

/** Follows a drag until the button is let go. */
function follow(cursor: string, move: (e: PointerEvent) => void, done: () => void) {
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    done()
  }
  document.body.style.cursor = cursor
  document.body.style.userSelect = 'none'
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

export function TerminalDock({ repo, onError }: { repo: RepoSummary; onError: (message: string) => void }) {
  const [open, setOpen] = useState(() => readStored(OPEN_KEY, false, { parse: asBool }))
  const [height, setHeight] = useState(() => clampHeight(readStored(HEIGHT_KEY, 320, { parse: asNumber }) || 320))
  const [maxed, setMaxed] = useState(false)
  const [terms, setTerms] = useState<Record<string, TerminalInfo>>({})
  const [layout, setLayoutState] = useState<Layout>(() => loadLayout(repo.id))
  const [loaded, setLoaded] = useState(false)
  const [supported, setSupported] = useState(true)
  const [focusTick, setFocusTick] = useState(0)
  const creating = useRef(false)
  // No shell in this repository yet: only the bar shows, not an empty half of the screen.
  const empty = loaded && supported && !layout.groups.length
  const shown = empty ? BAR_H : maxed ? maxHeight() : height

  const setLayout = useCallback(
    (fn: (l: Layout) => Layout, refocus = false) => {
      setLayoutState((l) => {
        const next = fn(l)
        saveLayout(repo.id, next)
        return next
      })
      if (refocus) setFocusTick((n) => n + 1)
    },
    [repo.id],
  )

  const create = useCallback(
    (how: 'tab' | 'split', run?: 'copilot') => {
      if (creating.current) return
      creating.current = true
      // a first guess at the size; the terminal fits itself once it is drawn
      const cols = Math.max(40, Math.floor((window.innerWidth - 40) / (how === 'split' ? 16 : 8)))
      const rows = Math.max(8, Math.floor(((maxed ? maxHeight() : height) - 50) / 17))
      api
        .openTerminal(repo.id, cols, rows, run)
        .then((t) => {
          setTerms((m) => ({ ...m, [t.id]: t }))
          setLayout((l) => (how === 'split' ? split(l, t.id) : addTab(l, t.id)), true)
        })
        .catch((e: Error) => onError(e.message))
        .finally(() => {
          creating.current = false
        })
    },
    [repo.id, maxed, height, onError, setLayout],
  )

  // The shells already running here; opening the panel by hand starts one if there are none.
  const wantShell = useRef(false)
  useEffect(() => {
    if (!open) return
    let stale = false
    api.terminals(repo.id).then(
      (r) => {
        if (stale) return
        setSupported(r.supported)
        setTerms(Object.fromEntries(r.terminals.map((t) => [t.id, t])))
        setLayout(
          (l) =>
            reconcile(
              l,
              r.terminals.map((t) => t.id),
            ),
          true,
        )
        setLoaded(true)
        if (r.supported && !r.terminals.length && wantShell.current) create('tab')
        wantShell.current = false
      },
      (e: Error) => !stale && onError(e.message),
    )
    return () => {
      stale = true
    }
    // create is left out on purpose: a new size must not reload the list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, repo.id, onError, setLayout])

  const toggle = useCallback(() => {
    setOpen((o) => {
      writeStored(OPEN_KEY, !o)
      if (!o) wantShell.current = true
      return !o
    })
    setFocusTick((n) => n + 1)
  }, [])

  const latest = useRef({ open, create })
  useEffect(() => {
    latest.current = { open, create }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Ctrl+`: show / hide
      if (e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'Backquote') {
        e.preventDefault()
        e.stopImmediatePropagation()
        toggle()
        return
      }
      // ⌘\ (Ctrl+Shift+\ off a Mac): another terminal beside the focused one
      const splitKey = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && e.shiftKey && !e.metaKey
      if (splitKey && !e.altKey && e.code === 'Backslash' && latest.current.open) {
        e.preventDefault()
        e.stopImmediatePropagation()
        latest.current.create('split')
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [toggle])
  useAsk('terminal', toggle)
  const newTab = (run?: 'copilot') => {
    if (!open) {
      writeStored(OPEN_KEY, true)
      setOpen(true)
    }
    create('tab', run)
  }
  useAsk('new-terminal', () => newTab())
  useAsk('copilot-terminal', () => newTab('copilot'))

  // leave room under the page for the panel (and for sticky side lists)
  useEffect(() => {
    if (!open) return
    document.documentElement.style.setProperty('--dock-h', `${shown * (uiScale() / 100)}px`)
    return () => {
      document.documentElement.style.removeProperty('--dock-h')
    }
  }, [open, shown])

  const close = (id: string) => {
    setLayout((l) => removePane(l, id), true)
    setTerms(({ [id]: _gone, ...rest }) => rest)
    // already gone on the server (it ended, or Reef restarted): nothing to close
    api.closeTerminal(id).catch(() => {})
    dropTerminal(id)
  }
  const closeGroup = (g: Group) => g.panes.forEach(close)

  const dragHeight = (e: React.PointerEvent) => {
    e.preventDefault()
    const scale = uiScale() / 100
    setMaxed(false)
    follow(
      'row-resize',
      (ev) => setHeight(clampHeight((window.innerHeight - ev.clientY) / scale)),
      () =>
        setHeight((h) => {
          writeStored(HEIGHT_KEY, h)
          return h
        }),
    )
  }

  const dragBorder = (e: React.PointerEvent, g: Group, i: number) => {
    e.preventDefault()
    const box = (e.currentTarget as HTMLElement).parentElement
    if (!box) return
    const row = g.dir === 'row'
    const rect = box.getBoundingClientRect()
    const total = row ? rect.width : rect.height
    const from = row ? e.clientX : e.clientY
    const start = [...g.sizes]
    follow(
      row ? 'col-resize' : 'row-resize',
      (ev) => {
        const delta = ((row ? ev.clientX : ev.clientY) - from) / total
        setLayoutState((l) => resizePanes(l, g.id, i, start, delta, MIN_PANE / total))
      },
      () => setLayout((l) => l, true),
    )
  }

  const group = layout.groups.find((g) => g.id === layout.active) ?? null
  const label = (g: Group) => g.panes.map((p) => terms[p]?.title ?? '…').join(' · ')

  if (!open) return null
  return (
    <>
      {/* the page scrolls past its end to stay clear of the panel */}
      <div aria-hidden style={{ height: shown }} />
      <section
        aria-label="Terminal"
        className="fixed right-0 bottom-0 left-[var(--side-w)] z-30 flex flex-col border-t border-line2 bg-surface shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
        style={{ height: shown }}
      >
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Drag to resize the terminal"
          onPointerDown={dragHeight}
          onDoubleClick={() => setMaxed((m) => !m)}
          className={cx('absolute inset-x-0 -top-1 z-10 h-2 cursor-row-resize', empty && 'hidden')}
        />
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line px-2">
          <div
            role="tablist"
            aria-label="Terminals"
            className="quiet-scroll flex min-w-0 items-center gap-0.5 overflow-x-auto"
          >
            {empty && (
              <button
                onClick={() => create('tab')}
                className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-acc hover:bg-sunken"
              >
                <Plus size={13} /> New terminal in {repo.name}
              </button>
            )}
            {layout.groups.map((g) => (
              <div
                key={g.id}
                className={cx(
                  'group flex h-7 shrink-0 items-center rounded-md text-[12px]',
                  g.id === layout.active ? 'bg-sunken text-ink' : 'text-ink2 hover:bg-sunken/60 hover:text-ink',
                )}
              >
                <button
                  role="tab"
                  aria-selected={g.id === layout.active}
                  onClick={() => setLayout((l) => ({ ...l, active: g.id, focus: g.panes[0] }), true)}
                  className="flex h-full max-w-[16rem] items-center gap-1.5 pr-1 pl-2"
                >
                  {g.panes.length > 1 ? (
                    g.dir === 'row' ? (
                      <Columns2 size={13} className="shrink-0" />
                    ) : (
                      <Rows2 size={13} className="shrink-0" />
                    )
                  ) : (
                    <SquareTerminal size={13} className="shrink-0" />
                  )}
                  <span className="truncate">{label(g)}</span>
                </button>
                <button
                  onClick={() => closeGroup(g)}
                  title={
                    g.panes.length > 1
                      ? 'Close this tab: ends its shells and what runs in them'
                      : 'Close this terminal: ends the shell and what runs in it'
                  }
                  aria-label={`Close ${label(g)}`}
                  className="mr-1 grid size-5 place-items-center rounded text-ink3 opacity-60 group-hover:opacity-100 hover:bg-line hover:text-ink"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
          {supported && (
            <button
              onClick={() => create('tab')}
              title={`New terminal in ${repo.name}`}
              aria-label="New terminal"
              className={iconButton}
            >
              <Plus size={15} />
            </button>
          )}
          <div className="flex-1" />
          {supported && (
            <>
              <button
                onClick={() => create('split')}
                disabled={!group}
                title={`Split: another terminal beside this one (${SPLIT_KEY})`}
                aria-label="Split the terminal"
                className={iconButton}
              >
                <Columns2 size={15} />
              </button>
              {group && group.panes.length > 1 && (
                <button
                  onClick={() => setLayout((l) => flip(l, group.id), true)}
                  title={group.dir === 'row' ? 'Stack these terminals' : 'Put these terminals side by side'}
                  aria-label={group.dir === 'row' ? 'Stack the terminals' : 'Side by side'}
                  className={iconButton}
                >
                  {group.dir === 'row' ? <Rows2 size={15} /> : <Columns2 size={15} />}
                </button>
              )}
              <span className="mx-1 h-4 w-px bg-line" />
            </>
          )}
          <span className="hidden shrink-0 font-mono text-[11px] text-ink3 sm:inline">Ctrl+`</span>
          <button
            onClick={() => setMaxed((m) => !m)}
            title={maxed ? 'Back to the size you chose' : 'Make the terminal as tall as it gets'}
            aria-label={maxed ? 'Restore the terminal size' : 'Maximize the terminal'}
            className={iconButton}
          >
            {maxed ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button
            onClick={toggle}
            title="Hide the terminal (the shells keep running)"
            aria-label="Hide the terminal"
            className={iconButton}
          >
            <ChevronDown size={15} />
          </button>
        </div>
        <div className="relative min-h-0 flex-1">
          {!supported ? (
            <p className="p-4 text-[13px] text-ink2">Terminals need macOS or Linux, with the script command.</p>
          ) : !loaded || empty ? null : (
            // Every tab stays drawn (hidden when not shown), so switching keeps each screen as it was.
            layout.groups.map((g) => (
              <div
                key={g.id}
                className={cx('absolute inset-0 flex', g.dir === 'column' && 'flex-col')}
                style={{ display: g.id === layout.active ? undefined : 'none' }}
              >
                {g.panes.map((p, i) => (
                  <Pane
                    key={p}
                    group={g}
                    index={i}
                    focused={g.id === layout.active && p === layout.focus}
                    focusTick={focusTick}
                    title={terms[p]?.title ?? ''}
                    onFocus={() =>
                      setLayoutState((l) => (l.focus === p && l.active === g.id ? l : { ...l, active: g.id, focus: p }))
                    }
                    onClose={() => close(p)}
                    onDragBorder={(e) => dragBorder(e, g, i - 1)}
                    onEven={() => setLayout((l) => setEven(l, g.id), true)}
                  />
                ))}
              </div>
            ))
          )}
        </div>
      </section>
    </>
  )
}

/** One terminal in a tab: its share of the room, the border before it, and a close button. */
function Pane({
  group,
  index,
  focused,
  focusTick,
  title,
  onFocus,
  onClose,
  onDragBorder,
  onEven,
}: {
  group: Group
  index: number
  focused: boolean
  focusTick: number
  title: string
  onFocus: () => void
  onClose: () => void
  onDragBorder: (e: React.PointerEvent) => void
  onEven: () => void
}) {
  const id = group.panes[index]
  const row = group.dir === 'row'
  const many = group.panes.length > 1
  return (
    <>
      {index > 0 && (
        <div
          role="separator"
          aria-orientation={row ? 'vertical' : 'horizontal'}
          aria-label="Drag to resize; double-click to share the room evenly"
          onPointerDown={onDragBorder}
          onDoubleClick={onEven}
          className={cx(
            'group/border relative z-10 shrink-0 bg-line',
            row ? 'w-px cursor-col-resize' : 'h-px cursor-row-resize',
          )}
        >
          {/* a wider grip than the line you see */}
          <span
            className={cx(
              'absolute transition-colors group-hover/border:bg-acc/50',
              row ? 'inset-y-0 -left-[3px] w-[7px]' : 'inset-x-0 -top-[3px] h-[7px]',
            )}
          />
        </div>
      )}
      <div
        className={cx(
          'group/pane relative min-h-0 min-w-0',
          many && 'border-t-2',
          many && (focused ? 'border-acc' : 'border-transparent'),
        )}
        style={{ flexBasis: 0, flexGrow: group.sizes[index] }}
      >
        <TerminalView id={id} focused={focused} focusTick={focusTick} onFocus={onFocus} onExit={onClose} />
        {many && (
          <button
            onClick={onClose}
            title={`Close ${title}: ends the shell and what runs in it`}
            aria-label={`Close ${title}`}
            className="absolute top-1 right-3 z-10 grid size-6 place-items-center rounded-md bg-surface text-ink3 opacity-0 shadow-sm group-hover/pane:opacity-100 hover:text-ink focus-visible:opacity-100"
          >
            <X size={13} />
          </button>
        )}
      </div>
    </>
  )
}
