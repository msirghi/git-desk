// Arranging the start page: every section as a tile in its column. Drag a tile within or
// across columns, or use its buttons / keys (⌥↑ ⌥↓ move, ⌥← ⌥→ other column, h hide).
import { useState } from 'react'
import { ArrowDown, ArrowLeftRight, ArrowUp, Eye, EyeOff, GripVertical, RotateCcw } from 'lucide-react'
import {
  SECTIONS,
  moveSection,
  nudgeSection,
  resetLayout,
  setCompact,
  setHidden,
  switchColumn,
  useHomeLayout,
  type SectionId,
} from '../../../../lib/homeLayout'
import { cx } from '../../../../lib/format'
import { Button } from '../../../../ui'
import { keys } from '../../../../lib/keyLabel'

type Drop = { column: 0 | 1; before: SectionId | null }

export function Customize({ onDone }: { onDone: () => void }) {
  const layout = useHomeLayout()
  const [dragging, setDragging] = useState<SectionId | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)

  const finish = () => {
    if (dragging && drop && drop.before !== dragging) moveSection(dragging, drop.column, drop.before)
    setDragging(null)
    setDrop(null)
  }

  return (
    <section aria-label="Arrange the start page" className="mt-10">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-[17px] font-semibold">Arrange the start page</h2>
        <Button kind="ghost" onClick={resetLayout}>
          <RotateCcw size={14} /> Reset
        </Button>
        <Button kind="primary" onClick={onDone} autoFocus>
          Done
        </Button>
      </div>
      <p className="mt-1 text-[13px] text-ink3">
        Drag a section within or across the columns, or focus it and press {keys('⌥↑ ⌥↓')} to move, {keys('⌥← ⌥→')} for
        the other column, h to hide or show. Kept in this browser.
      </p>
      <label className="mt-5 flex w-fit items-center gap-2 text-[13px] text-ink2">
        <input
          type="checkbox"
          checked={!layout.hidden.includes('morning')}
          onChange={(e) => setHidden('morning', !e.target.checked)}
          className="accent-acc"
        />
        {SECTIONS.morning.name}, above both columns, after a few hours away
      </label>
      <label className="mt-2 flex w-fit items-center gap-2 text-[13px] text-ink2">
        <input
          type="checkbox"
          checked={layout.compact}
          onChange={(e) => setCompact(e.target.checked)}
          className="accent-acc"
        />
        Compact: lower rows, more on one screen
      </label>
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)]">
        {layout.columns.map((ids, col) => (
          <ul
            key={col}
            aria-label={col === 0 ? 'Left column' : 'Right column'}
            onDragOver={(e) => {
              if (!dragging) return
              e.preventDefault()
              // below the last tile: the end of this column
              if (e.target === e.currentTarget) setDrop({ column: col as 0 | 1, before: null })
            }}
            onDrop={(e) => {
              e.preventDefault()
              finish()
            }}
            className={cx(
              'min-h-40 space-y-2 rounded-xl border border-dashed p-2',
              drop?.column === col && drop.before === null ? 'border-acc' : 'border-line2',
            )}
          >
            {ids.map((id, i) => (
              <Tile
                key={id}
                id={id}
                hidden={layout.hidden.includes(id)}
                first={i === 0}
                last={i === ids.length - 1}
                column={col as 0 | 1}
                dragging={dragging === id}
                line={drop?.before === id && drop.column === col}
                onDragStart={() => setDragging(id)}
                onDragOver={(after) =>
                  dragging &&
                  dragging !== id &&
                  setDrop({ column: col as 0 | 1, before: after ? (ids[i + 1] ?? null) : id })
                }
                onDragEnd={() => {
                  setDragging(null)
                  setDrop(null)
                }}
              />
            ))}
          </ul>
        ))}
      </div>
    </section>
  )
}

function Tile(p: {
  id: SectionId
  hidden: boolean
  first: boolean
  last: boolean
  column: 0 | 1
  dragging: boolean
  line: boolean
  onDragStart: () => void
  onDragOver: (after: boolean) => void
  onDragEnd: () => void
}) {
  const s = SECTIONS[p.id]
  const canHide = p.id !== 'repos'
  const keep = (e: React.KeyboardEvent<HTMLElement>) => {
    const el = e.currentTarget
    // the tile re-renders in its new place: keep the focus on it
    requestAnimationFrame(() => ((document.querySelector(`[data-tile="${p.id}"]`) as HTMLElement | null) ?? el).focus())
  }
  const onKey = (e: React.KeyboardEvent<HTMLLIElement>) => {
    if (e.target !== e.currentTarget) return
    if (e.altKey && e.key === 'ArrowUp') nudgeSection(p.id, -1)
    else if (e.altKey && e.key === 'ArrowDown') nudgeSection(p.id, 1)
    else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      if ((e.key === 'ArrowLeft') !== (p.column === 0)) switchColumn(p.id)
    } else if (e.key === 'h' && canHide && !e.metaKey && !e.ctrlKey) setHidden(p.id, !p.hidden)
    else return
    e.preventDefault()
    keep(e)
  }
  return (
    <li
      data-tile={p.id}
      tabIndex={0}
      draggable
      aria-label={`${s.name}${p.hidden ? ', hidden' : ''}`}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight h"
      onKeyDown={onKey}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', p.id)
        p.onDragStart()
      }}
      onDragOver={(e) => {
        e.preventDefault()
        const box = e.currentTarget.getBoundingClientRect()
        p.onDragOver(e.clientY > box.top + box.height / 2)
      }}
      onDragEnd={p.onDragEnd}
      className={cx(
        'flex cursor-grab items-center gap-2 rounded-lg border border-line bg-surface px-2 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-acc',
        p.dragging && 'opacity-50',
        p.line && 'shadow-[inset_0_2px_0_var(--color-acc)]',
        p.hidden && 'bg-sunken',
      )}
    >
      <GripVertical size={15} className="shrink-0 text-ink3" />
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate text-[14px] font-medium', p.hidden && 'text-ink3 line-through')}>
          {s.name}
        </span>
        <span className="block truncate text-[12px] text-ink3">{p.hidden ? 'Hidden' : s.hint}</span>
      </span>
      <IconButton label="Move up" disabled={p.first} onClick={() => nudgeSection(p.id, -1)}>
        <ArrowUp size={14} />
      </IconButton>
      <IconButton label="Move down" disabled={p.last} onClick={() => nudgeSection(p.id, 1)}>
        <ArrowDown size={14} />
      </IconButton>
      <IconButton label="Move to the other column" onClick={() => switchColumn(p.id)}>
        <ArrowLeftRight size={14} />
      </IconButton>
      <IconButton
        label={canHide ? (p.hidden ? 'Show' : 'Hide') : 'Repositories always show'}
        disabled={!canHide}
        pressed={p.hidden}
        onClick={() => setHidden(p.id, !p.hidden)}
      >
        {p.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
      </IconButton>
    </li>
  )
}

function IconButton({
  label,
  disabled,
  pressed,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  pressed?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="grid size-7 shrink-0 place-items-center rounded text-ink2 hover:bg-sunken hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  )
}
