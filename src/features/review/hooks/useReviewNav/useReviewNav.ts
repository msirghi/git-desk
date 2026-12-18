// Moving through a review: which file you are reading (the one under the sticky bar),
// jumping between files, "next unviewed", and the keyboard shortcuts for all of it.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FileChange } from '../../../../../shared/types/index.ts'

/** Height of the sticky bar (it can wrap): a file whose header reached it is the one being read. */
const barHeight = () =>
  (document.querySelector<HTMLElement>('[data-review-root] .sticky.top-0')?.offsetHeight ?? 48) + 16

export const fileId = (path: string) => `file:${path}`

export interface NavActions {
  jump: (path: string) => void
  toggleViewed?: (f: FileChange) => void
  toggleSplit: () => void
  toggleWhitespace: () => void
  toggleAll: () => void
  toggleHelp: () => void
  openFind: () => void
  /** Uncommitted changes only: newest first on / off. */
  toggleLatest?: () => void
}

export function useReviewNav(files: FileChange[], actions: NavActions, keys: boolean) {
  const [current, setCurrent] = useState<string | null>(null)
  const latest = useRef({ files, actions })
  useLayoutEffect(() => {
    latest.current = { files, actions }
  })

  const currentIndex = useCallback((): number => {
    const list = latest.current.files
    let idx = 0
    list.forEach((f, i) => {
      const el = document.getElementById(fileId(f.path))
      if (el && el.getBoundingClientRect().top <= barHeight()) idx = i
    })
    return idx
  }, [])

  // Track the file being read, for its name in the sticky bar.
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const list = latest.current.files
      const first = list[0] && document.getElementById(fileId(list[0].path))
      const started = !!first && first.getBoundingClientRect().top <= barHeight()
      setCurrent(started ? (list[currentIndex()]?.path ?? null) : null)
    }
    const onScroll = () => {
      if (!frame) frame = window.setTimeout(update, 50)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) clearTimeout(frame)
    }
  }, [currentIndex, files])

  const go = useCallback(
    (delta: number) => {
      const list = latest.current.files
      if (!list.length) return
      const i = currentIndex()
      const el = document.getElementById(fileId(list[i].path))
      // "Previous" from the middle of a file first goes back to its start.
      if (delta < 0 && el && el.getBoundingClientRect().top < barHeight() - 20)
        return latest.current.actions.jump(list[i].path)
      const next = Math.min(list.length - 1, Math.max(0, i + delta))
      latest.current.actions.jump(list[next].path)
    },
    [currentIndex],
  )

  /** Marks the file you are reading as viewed and goes to the next one you have not viewed. */
  const nextUnviewed = useCallback(() => {
    const { files: list, actions: a } = latest.current
    if (!list.length) return
    const i = currentIndex()
    const here = list[i]
    const started = (document.getElementById(fileId(here.path))?.getBoundingClientRect().top ?? 1e9) <= barHeight()
    if (a.toggleViewed && started && !here.reviewed) a.toggleViewed(here)
    // Not inside a file yet (top of the page): the first candidate is this one.
    const order = started ? [...list.slice(i + 1), ...list.slice(0, i + 1)] : [...list.slice(i), ...list.slice(0, i)]
    const target = order.find((f) => !f.reviewed && !(started && f.path === here.path))
    if (target) a.jump(target.path)
  }, [currentIndex])

  useEffect(() => {
    if (!keys) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]')) return
      const { files: list, actions: a } = latest.current
      const run: Record<string, () => void> = {
        n: nextUnviewed,
        j: () => go(1),
        k: () => go(-1),
        v: () => {
          const f = list[currentIndex()]
          if (f && a.toggleViewed) a.toggleViewed(f)
        },
        s: a.toggleSplit,
        w: a.toggleWhitespace,
        e: a.toggleAll,
        '?': a.toggleHelp,
        f: a.openFind,

        '/': () => {
          const input = [...document.querySelectorAll<HTMLInputElement>('[data-review-filter]')].find(
            (x) => x.offsetParent !== null,
          )
          input?.focus()
        },
      }
      if (a.toggleLatest) run.l = a.toggleLatest
      const fn = run[e.key]
      if (!fn) return
      e.preventDefault()
      fn()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keys, go, nextUnviewed, currentIndex])

  return { current, nextUnviewed }
}

export const SHORTCUTS: [string, string][] = [
  ['n', 'Mark viewed, go to the next unviewed file'],
  ['j / k', 'Next / previous file'],
  ['v', 'Toggle Viewed on this file'],
  ['e', 'Collapse or expand all files'],
  ['w', 'Hide or show whitespace changes'],
  ['s', 'Unified or side by side'],
  ['f', 'Find in the diffs (↵ next, ⇧↵ previous)'],
  ['l', 'Latest changes first (uncommitted changes)'],
  ['/', 'Filter files'],
  ['?', 'Show these shortcuts'],
  ['⇧⌫', 'Back to the start page'],
  ['⌘U', 'Search anything, from any page'],
  ['⇧1 … ⇧9', 'Go to a tab by its place'],
  ['⇧← / ⇧→', 'Previous / next tab'],
  ['⇧W', 'Close this tab'],
  ['⌃Tab', 'Switch tabs, the last used first: hold ⌃, press Tab'],
  ['⌘E', 'Recent files, in every repository'],
  ['g h', 'Start page'],
  ['g t', 'Your to-dos: write a new one'],
  ['g p', 'Pull requests'],
  ['g i', 'Issues'],
  ['g d', 'Deployments'],
  ['g s', 'Settings'],
]
