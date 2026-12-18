import { X } from 'lucide-react'

import { cx } from '../../../../../lib/format'
import { type Group } from '../../../../../lib/terminalLayout'

import { TerminalView } from '../../../../../components/terminal/TerminalView'

/** One terminal in a tab: its share of the room, the border before it, and a close button. */
interface PaneProps {
  group: Group
  index: number
  focused: boolean
  focusTick: number
  title: string
  onFocus: () => void
  onClose: () => void
  onDragBorder: (e: React.PointerEvent) => void
  onEven: () => void
}

export function Pane({ group, index, focused, focusTick, title, onFocus, onClose, onDragBorder, onEven }: PaneProps) {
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
