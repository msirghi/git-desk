// The start page's layout: which sections show, in which column and in what order.
// Kept in this browser, like favorites.
import { useSyncExternalStore } from 'react'

export type SectionId = 'morning' | 'copilot' | 'todos' | 'pulls' | 'tickets' | 'repos'

export const SECTIONS: Record<SectionId, { name: string; hint: string }> = {
  morning: { name: 'While you were away', hint: 'What happened since you were last here' },
  copilot: { name: 'Copilot', hint: 'Tasks given to Copilot CLI, in every folder' },
  todos: { name: 'To do', hint: 'Your to-dos and TODO comments from the code' },
  pulls: { name: 'Pull requests', hint: 'Waiting for your review, and your own with their checks' },
  tickets: { name: 'Tickets', hint: 'Jira issues (when Jira is set up)' },
  repos: { name: 'Repositories', hint: 'Every repository with its status; it cannot be hidden' },
}

export interface HomeLayout {
  /** The wide column and the narrow one. "While you were away" is above both, never in a column. */
  columns: [SectionId[], SectionId[]]
  hidden: SectionId[]
  /** Lower rows, for more on one screen. */
  compact: boolean
}

const STORE = 'git-desk:home-layout-v2'
const ALL = Object.keys(SECTIONS) as SectionId[]
const IN_COLUMNS: SectionId[] = ALL.filter((x) => x !== 'morning')
export const DEFAULT_LAYOUT: HomeLayout = {
  columns: [
    ['pulls', 'repos'],
    ['tickets', 'todos', 'copilot'],
  ],
  hidden: [],
  compact: false,
}
const listeners = new Set<() => void>()

/** Keeps a stored layout sane: known sections once each; new ones go where the default puts them. */
function clean(v: unknown): HomeLayout {
  const o = (v ?? {}) as Partial<HomeLayout>
  const seen = new Set<SectionId>()
  const pick = (list: unknown): SectionId[] =>
    (Array.isArray(list) ? list : []).filter((x): x is SectionId => {
      if (!IN_COLUMNS.includes(x as SectionId) || seen.has(x as SectionId)) return false
      seen.add(x as SectionId)
      return true
    })
  const cols = Array.isArray(o.columns) ? o.columns : []
  const columns: [SectionId[], SectionId[]] = [pick(cols[0]), pick(cols[1])]
  DEFAULT_LAYOUT.columns.forEach((def, i) => {
    for (const id of def)
      if (!seen.has(id)) {
        seen.add(id)
        columns[i].push(id)
      }
  })
  const hidden = (Array.isArray(o.hidden) ? o.hidden : []).filter(
    (x): x is SectionId => ALL.includes(x as SectionId) && x !== 'repos',
  )
  return { columns, hidden: [...new Set(hidden)], compact: o.compact === true }
}

let layout: HomeLayout = (() => {
  try {
    return clean(JSON.parse(localStorage.getItem(STORE) ?? 'null'))
  } catch {
    return clean(null)
  }
})()

function save(next: HomeLayout) {
  layout = clean(next)
  localStorage.setItem(STORE, JSON.stringify(layout))
  for (const l of listeners) l()
}

export function useHomeLayout(): HomeLayout {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => layout,
  )
}

export const columnOf = (l: HomeLayout, id: SectionId): 0 | 1 => (l.columns[0].includes(id) ? 0 : 1)

/** Puts a section into a column, before another section (null: at the end). */
export function moveSection(id: SectionId, column: 0 | 1, before: SectionId | null) {
  const columns = layout.columns.map((c) => c.filter((x) => x !== id)) as [SectionId[], SectionId[]]
  const at = before ? columns[column].indexOf(before) : -1
  columns[column].splice(at < 0 ? columns[column].length : at, 0, id)
  save({ ...layout, columns })
}

/** One place up or down in its column. */
export function nudgeSection(id: SectionId, delta: -1 | 1) {
  const col = columnOf(layout, id)
  const list = layout.columns[col]
  const i = list.indexOf(id)
  const j = i + delta
  if (j < 0 || j >= list.length) return
  moveSection(id, col, delta < 0 ? list[j] : (list[j + 1] ?? null))
}

/** To the other column, at the same height where it can. */
export function switchColumn(id: SectionId) {
  const col = columnOf(layout, id)
  const other = layout.columns[col === 0 ? 1 : 0]
  const i = layout.columns[col].indexOf(id)
  moveSection(id, col === 0 ? 1 : 0, other[i] ?? null)
}

export function setHidden(id: SectionId, hide: boolean) {
  if (id === 'repos') return
  save({ ...layout, hidden: hide ? [...layout.hidden, id] : layout.hidden.filter((x) => x !== id) })
}

export const setCompact = (compact: boolean) => save({ ...layout, compact })

export const resetLayout = () => save(DEFAULT_LAYOUT)
