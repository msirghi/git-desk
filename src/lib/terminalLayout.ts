// How the terminal panel is laid out: tabs ("groups"), each with one or more terminals
// side by side or stacked, every one with its share of the space. Kept per repository in
// this browser. The shells themselves live in Reef: a layout is checked against the
// ones still running each time it is read.
import { asObject, readStored, writeStored } from './storage'

export type Direction = 'row' | 'column'

export interface Group {
  id: string
  /** Terminal ids, left to right (or top to bottom). */
  panes: string[]
  /** Each pane's share, adding up to 1. */
  sizes: number[]
  dir: Direction
}

export interface Layout {
  groups: Group[]
  /** The tab shown. */
  active: string | null
  /** The terminal that has the keyboard. */
  focus: string | null
}

export const EMPTY: Layout = { groups: [], active: null, focus: null }
const key = (repoId: string) => `git-desk:terminal-layout:${repoId}`
const newId = () => Math.random().toString(36).slice(2, 10)
const even = (n: number) => Array.from({ length: n }, () => 1 / n)

/** A stored layout made sane: groups with panes, sizes that fit them. */
function cleanLayout(v: unknown): Layout | undefined {
  const raw = asObject<Partial<Layout>>(v)
  if (!raw || !Array.isArray(raw.groups)) return undefined
  const groups = raw.groups
    .filter((g: Group) => g && Array.isArray(g.panes) && g.panes.length)
    .map((g: Group) => ({
      id: String(g.id),
      panes: g.panes.map(String),
      sizes: Array.isArray(g.sizes) && g.sizes.length === g.panes.length ? g.sizes.map(Number) : even(g.panes.length),
      dir: g.dir === 'column' ? ('column' as const) : ('row' as const),
    }))
  return { groups, active: raw.active ?? null, focus: raw.focus ?? null }
}

export const loadLayout = (repoId: string): Layout => readStored(key(repoId), EMPTY, { parse: cleanLayout })

export function saveLayout(repoId: string, l: Layout) {
  writeStored(key(repoId), l)
}

/** Shares that add up to 1 again (after a pane left). */
function normalize(sizes: number[]): number[] {
  const sum = sizes.reduce((a, b) => a + b, 0)
  return sum > 0 ? sizes.map((s) => s / sum) : even(sizes.length)
}

/** Keeps the active tab and the focus on something that exists. */
function settle(l: Layout): Layout {
  const groups = l.groups.filter((g) => g.panes.length)
  const active = groups.find((g) => g.id === l.active) ?? groups.at(-1) ?? null
  const focus = active && l.focus && active.panes.includes(l.focus) ? l.focus : (active?.panes[0] ?? null)
  return { groups, active: active?.id ?? null, focus }
}

/** Drops terminals that have ended; gives each one not in the layout a tab of its own. */
export function reconcile(l: Layout, alive: string[]): Layout {
  const live = new Set(alive)
  const groups = l.groups.map((g) => {
    const keep = g.panes.map((p, i) => [p, g.sizes[i]] as const).filter(([p]) => live.has(p))
    return { ...g, panes: keep.map(([p]) => p), sizes: normalize(keep.map(([, s]) => s)) }
  })
  const placed = new Set(groups.flatMap((g) => g.panes))
  for (const id of alive) if (!placed.has(id)) groups.push({ id: newId(), panes: [id], sizes: [1], dir: 'row' })
  return settle({ ...l, groups })
}

/** A new terminal in a tab of its own. */
export function addTab(l: Layout, id: string): Layout {
  const g: Group = { id: newId(), panes: [id], sizes: [1], dir: 'row' }
  return { groups: [...l.groups, g], active: g.id, focus: id }
}

/** A new terminal next to the focused one, in the tab shown: the focused pane gives it half its room. */
export function split(l: Layout, id: string): Layout {
  const g = l.groups.find((x) => x.id === l.active)
  if (!g) return addTab(l, id)
  const at = Math.max(0, g.panes.indexOf(l.focus ?? ''))
  const half = g.sizes[at] / 2
  const panes = [...g.panes.slice(0, at + 1), id, ...g.panes.slice(at + 1)]
  const sizes = [...g.sizes.slice(0, at), half, half, ...g.sizes.slice(at + 1)]
  return {
    ...l,
    groups: l.groups.map((x) => (x.id === g.id ? { ...g, panes, sizes } : x)),
    focus: id,
  }
}

export function removePane(l: Layout, id: string): Layout {
  return settle({
    ...l,
    groups: l.groups.map((g) => {
      const i = g.panes.indexOf(id)
      if (i < 0) return g
      // the neighbour takes the room
      const sizes = g.sizes.filter((_, j) => j !== i)
      if (sizes.length) sizes[Math.max(0, i - 1)] += g.sizes[i]
      return { ...g, panes: g.panes.filter((p) => p !== id), sizes: normalize(sizes) }
    }),
    focus: l.focus === id ? null : l.focus,
  })
}

/** Moves the border after pane i by `delta` (a share), keeping both panes at least `min`. */
export function resizePanes(
  l: Layout,
  groupId: string,
  i: number,
  start: number[],
  delta: number,
  min: number,
): Layout {
  return {
    ...l,
    groups: l.groups.map((g) => {
      if (g.id !== groupId || i + 1 >= start.length) return g
      const pair = start[i] + start[i + 1]
      const m = Math.min(min, pair / 2)
      const a = Math.max(m, Math.min(pair - m, start[i] + delta))
      const sizes = [...start]
      sizes[i] = a
      sizes[i + 1] = pair - a
      return { ...g, sizes }
    }),
  }
}

export function setEven(l: Layout, groupId: string): Layout {
  return { ...l, groups: l.groups.map((g) => (g.id === groupId ? { ...g, sizes: even(g.panes.length) } : g)) }
}

export function flip(l: Layout, groupId: string): Layout {
  return {
    ...l,
    groups: l.groups.map((g) => (g.id === groupId ? { ...g, dir: g.dir === 'row' ? 'column' : 'row' } : g)),
  }
}

/** The terminal before or after the focused one, across tabs too. */
export function step(l: Layout, by: 1 | -1): Layout {
  const order = l.groups.flatMap((g) => g.panes.map((p) => [g.id, p] as const))
  if (!order.length) return l
  const i = order.findIndex(([, p]) => p === l.focus)
  const [active, focus] = order[(i + by + order.length) % order.length]
  return { ...l, active, focus }
}
