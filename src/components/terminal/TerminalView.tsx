// One terminal: xterm.js drawing a shell that runs on the git-desk server. It connects
// with a one-time ticket (see server/terminal.ts), comes back after a dropped connection,
// and on a reload shows what the shell printed so far.
import { useEffect, useRef } from 'react'
import { Terminal, type ITheme } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import '@xterm/xterm/css/xterm.css'
import { api } from '../../lib/api'
import { TERM_SIZE_EVENT, stepTermSize, termSize, uiScale } from '../../lib/appearance'

const LIGHT: ITheme = {
  black: '#24292f',
  red: '#cf222e',
  green: '#116329',
  yellow: '#7d4e00',
  blue: '#0969da',
  magenta: '#8250df',
  cyan: '#1b7c83',
  white: '#6e7781',
  brightBlack: '#57606a',
  brightRed: '#a40e26',
  brightGreen: '#1a7f37',
  brightYellow: '#633c01',
  brightBlue: '#218bff',
  brightMagenta: '#a475f9',
  brightCyan: '#3192aa',
  brightWhite: '#8c959f',
}
const DARK: ITheme = {
  black: '#484f58',
  red: '#ff7b72',
  green: '#3fb950',
  yellow: '#d29922',
  blue: '#58a6ff',
  magenta: '#bc8cff',
  cyan: '#39c5cf',
  white: '#b1bac4',
  brightBlack: '#6e7681',
  brightRed: '#ffa198',
  brightGreen: '#56d364',
  brightYellow: '#e3b341',
  brightBlue: '#79c0ff',
  brightMagenta: '#d2a8ff',
  brightCyan: '#56d4dd',
  brightWhite: '#f0f6fc',
}

const MAC = /Mac|iPhone|iPad/.test(navigator.platform)

// Opens a link in the terminal: a web address only, and without xterm's own "are you
// sure?" dialog. A program that follows the mouse (Copilot, Claude, vim with the mouse on)
// gets the click as well, and may open the link itself: then only ⌘-click (Ctrl-click off
// a Mac) is ours, as in iTerm, or one click would open two tabs.
let lastLink: MouseEvent | null = null
function openLink(t: Terminal, e: MouseEvent, uri: string) {
  if (!/^https?:\/\//i.test(uri)) return
  if (t.modes.mouseTrackingMode !== 'none' && !(MAC ? e.metaKey : e.ctrlKey)) return
  if (e === lastLink) return // the same click, found by both kinds of link
  lastLink = e
  window.open(uri, '_blank', 'noopener,noreferrer')
}

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace"

/** The app's own colors (light or dark), with ANSI colors that read on them. */
function theme(): ITheme {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string) => css.getPropertyValue(name).trim()
  const dark = document.documentElement.dataset.theme === 'dark'
  return {
    ...(dark ? DARK : LIGHT),
    background: v('--color-surface'),
    foreground: v('--color-ink'),
    cursor: v('--color-ink'),
    cursorAccent: v('--color-surface'),
    selectionBackground: dark ? '#3b3f6b' : '#c7cbff',
  }
}

export function TerminalView({
  id,
  focused,
  focusTick,
  onFocus,
  onExit,
}: {
  id: string
  /** This one has the keyboard (in the tab shown). */
  focused: boolean
  /** Changes when the focused terminal should take the keyboard again. */
  focusTick: number
  /** You clicked into it or tabbed to it. */
  onFocus: () => void
  /** The shell has ended and a key was pressed: close it. */
  onExit: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const term = useRef<Terminal | null>(null)
  const fit = useRef<FitAddon | null>(null)
  const onExitRef = useRef(onExit)
  const onFocusRef = useRef(onFocus)
  useEffect(() => {
    onFocusRef.current = onFocus
    onExitRef.current = onExit
  })

  useEffect(() => {
    const el = box.current
    if (!el) return
    const t = new Terminal({
      fontFamily: MONO,
      fontSize: termSize(),
      lineHeight: 1.2,
      cursorBlink: true,
      scrollback: 5000,
      macOptionIsMeta: true,
      allowProposedApi: false,
      linkHandler: { activate: (e, uri) => openLink(t, e, uri), allowNonHttpProtocols: false },
      theme: theme(),
    })
    let ws: WebSocket | null = null
    let disposed = false
    let ended = false
    let tries = 0
    const f = new FitAddon()
    t.loadAddon(f)
    // addresses printed as plain text
    t.loadAddon(new WebLinksAddon((e, uri) => openLink(t, e, uri)))
    t.attachCustomKeyEventHandler((e) => {
      // Ctrl+` belongs to the panel (show / hide), not to the shell
      if (e.ctrlKey && e.code === 'Backquote') return false
      // ⌘+ / ⌘− / ⌘0 (Ctrl off a Mac): the terminal's text only, not the whole page
      const zoomKey = MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
      if (zoomKey && !e.altKey) {
        const dir = { Equal: 1, NumpadAdd: 1, Minus: -1, NumpadSubtract: -1, Digit0: 0, Numpad0: 0 }[e.code] as
          | -1
          | 0
          | 1
          | undefined
        if (dir !== undefined) {
          e.preventDefault()
          if (e.type === 'keydown') stepTermSize(dir)
          return false
        }
      }
      // Shift+Enter: a new line, not "send" (Ctrl+J, which Copilot, Claude and the like read
      // as a line break; a shell runs the command, as with Enter)
      if (e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault()
        if (e.type === 'keydown' && !ended) send({ t: 'i', d: '\n' })
        return false
      }
      return true
    })
    t.open(el)
    // measured with a fallback font if JetBrains Mono came later: measure again
    void document.fonts.ready.then(() => {
      if (disposed) return
      t.options.fontFamily = MONO
      if (el.offsetWidth) f.fit()
    })
    const focusIn = () => onFocusRef.current()
    t.textarea?.addEventListener('focus', focusIn)
    term.current = t
    fit.current = f

    const send = (m: object) => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m))
    }
    const finish = () => {
      if (ended) return
      ended = true
      t.write('\r\n\x1b[2m[The shell has ended. Press any key to close.]\x1b[0m')
    }
    const connect = async () => {
      let ticket: string
      try {
        ticket = (await api.terminalTicket(id)).ticket
      } catch {
        // gone: Git Desk restarted, or the terminal was closed elsewhere
        if (!disposed) finish()
        return
      }
      if (disposed) return
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      const s = new WebSocket(`${proto}://${location.host}/api/terminals/ws?ticket=${encodeURIComponent(ticket)}`)
      ws = s
      s.onopen = () => {
        tries = 0
        if (el.offsetWidth) f.fit()
        send({ t: 'r', cols: t.cols, rows: t.rows })
      }
      s.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as { t: string; d?: string; replay?: boolean }
        if (m.t === 'o' && typeof m.d === 'string') {
          if (m.replay) t.reset()
          t.write(m.d)
        } else if (m.t === 'exit') finish()
      }
      s.onclose = () => {
        if (disposed || ended || ws !== s) return
        if (tries++ < 3) setTimeout(() => void connect(), 400 * tries)
        else finish()
      }
    }
    void connect()

    const input = t.onData((d) => {
      if (ended) onExitRef.current()
      else send({ t: 'i', d })
    })
    const resized = t.onResize(({ cols, rows }) => send({ t: 'r', cols, rows }))

    // follow the panel's size, and the app's light / dark look
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (el.offsetWidth && el.offsetHeight) f.fit()
      })
    })
    observer.observe(el)
    const sized = () => {
      t.options.fontSize = termSize()
      if (el.offsetWidth && el.offsetHeight) f.fit()
    }
    window.addEventListener(TERM_SIZE_EVENT, sized)
    const looks = new MutationObserver(() => {
      t.options.theme = theme()
    })
    looks.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      looks.disconnect()
      window.removeEventListener(TERM_SIZE_EVENT, sized)
      t.textarea?.removeEventListener('focus', focusIn)
      input.dispose()
      resized.dispose()
      ws?.close()
      t.dispose()
      term.current = null
      fit.current = null
    }
  }, [id])

  useEffect(() => {
    if (!focused) return
    const el = box.current
    if (el?.offsetWidth) fit.current?.fit()
    term.current?.focus()
  }, [focused, focusTick])

  return (
    <div
      ref={box}
      className="absolute inset-0 py-1 pl-2"
      // The interface zoom (Settings) would blur xterm's canvas and shift the mouse:
      // undo it here and scale the font instead.
      style={{ zoom: 100 / uiScale() }}
    />
  )
}
