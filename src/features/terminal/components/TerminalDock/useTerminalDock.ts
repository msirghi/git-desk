import { useCallback, useEffect, useRef, useState } from 'react'

import type { TerminalInfo } from '../../../../../shared/types.ts'

import { api } from '../../../../lib/api'
import { uiScale } from '../../../../lib/appearance'
import { useAsk } from '../../../../lib/commands'
import { asBool, asNumber, readStored, writeStored } from '../../../../lib/storage'
import {
  addTab,
  loadLayout,
  reconcile,
  removePane,
  resizePanes,
  saveLayout,
  split,
  type Group,
  type Layout,
} from '../../../../lib/terminalLayout'

import { dropTerminal } from '../../../../components/terminal/liveTerminal'

import type { TerminalDockProps } from './types'

const OPEN_KEY = 'git-desk:terminal-open'
const HEIGHT_KEY = 'git-desk:terminal-height'
/** The panel's bar alone (h-9 and its border). */
const BAR_H = 37
const MIN_HEIGHT = 140
/** The smallest a pane gets when you drag a border, in pixels. */
const MIN_PANE = 120
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
export const SPLIT_KEY = isMac ? '⌘\\' : 'Ctrl+Shift+\\'
const maxHeight = () => Math.round((window.innerHeight * 0.85) / (uiScale() / 100))
const clampHeight = (h: number) => Math.max(MIN_HEIGHT, Math.min(maxHeight(), Math.round(h)))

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

export function useTerminalDock({ repo, onError }: TerminalDockProps) {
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

  return {
    open,
    shown,
    empty,
    maxed,
    setMaxed,
    terms,
    layout,
    setLayout,
    setLayoutState,
    loaded,
    supported,
    focusTick,
    group,
    label,
    create,
    close,
    closeGroup,
    toggle,
    dragHeight,
    dragBorder,
  }
}
