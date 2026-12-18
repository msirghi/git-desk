import { ChevronDown, Columns2, Maximize2, Minimize2, Plus, Rows2, SquareTerminal, X } from 'lucide-react'

import { cx } from '../../../../lib/format'
import { flip, setEven } from '../../../../lib/terminalLayout'

import { Pane } from './Pane'
import type { TerminalDockProps } from './types'
import { useTerminalDock, SPLIT_KEY } from './useTerminalDock'

const iconButton =
  'grid size-7 shrink-0 place-items-center rounded-md text-ink2 hover:bg-sunken hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent'

export function TerminalDock(props: TerminalDockProps) {
  const { repo } = props
  const {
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
  } = useTerminalDock(props)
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
