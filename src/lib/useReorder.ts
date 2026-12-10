// Reordering a list by hand: drag a row (a line shows where it lands), or ⌥↑ / ⌥↓ on a
// focused row. onMove gets the row and the one it now goes before (null: the end).
import { useState } from 'react'

export function useReorder(ids: string[], onMove: (id: string, before: string | null) => void) {
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<{ id: string; after: boolean } | null>(null)

  const moveBy = (id: string, delta: -1 | 1) => {
    const i = ids.indexOf(id)
    const j = i + delta
    if (i < 0 || j < 0 || j >= ids.length) return
    onMove(id, delta < 0 ? ids[j] : (ids[j + 1] ?? null))
  }

  const props = (id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      setDragging(id)
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', id)
    },
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!dragging || dragging === id) return
      e.preventDefault()
      const box = e.currentTarget.getBoundingClientRect()
      const after = e.clientY > box.top + box.height / 2
      if (over?.id !== id || over.after !== after) setOver({ id, after })
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      if (dragging && over && dragging !== over.id) {
        const at = ids.indexOf(over.id)
        const before = over.after ? (ids[at + 1] ?? null) : over.id
        if (before !== dragging) onMove(dragging, before)
      }
      setDragging(null)
      setOver(null)
    },
    onDragEnd: () => {
      setDragging(null)
      setOver(null)
    },
  })

  /** For a row's keydown: ⌥↑ / ⌥↓ move it. True when it did. */
  const onKey = (id: string, e: React.KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return false
    e.preventDefault()
    e.stopPropagation()
    moveBy(id, e.key === 'ArrowUp' ? -1 : 1)
    return true
  }

  /** The drop line's class for this row. */
  const line = (id: string) =>
    over?.id === id
      ? over.after
        ? 'shadow-[inset_0_-2px_0_var(--color-acc)]'
        : 'shadow-[inset_0_2px_0_var(--color-acc)]'
      : dragging === id
        ? 'opacity-50'
        : ''

  return { props, onKey, line }
}
