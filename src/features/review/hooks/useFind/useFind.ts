// Find in the review: which files have hits (they open), how many hits, stepping through them.
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import type { FileChange } from '../../../../../shared/types/index.ts'
import { filesWithHits } from '../../../../lib/find'

const hits = () => [...document.querySelectorAll<HTMLElement>('[data-review-root] .word-find')]

export function useFind(files: FileChange[], setOpen: Dispatch<SetStateAction<Record<string, boolean>>>) {
  const [active, setActive] = useState(false)
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(0)
  const [index, setIndex] = useState(-1)
  const q = active ? query.trim() : ''

  // Open the files that have hits.
  useEffect(() => {
    if (!q) return
    const paths = filesWithHits(files, q)
    if (paths.size) setOpen((o) => ({ ...o, ...Object.fromEntries([...paths].map((p) => [p, true])) }))
  }, [q, files, setOpen])

  // Count after the diffs have re-rendered with the marks.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setCount(q ? hits().length : 0)
      setIndex(-1)
    })
    return () => cancelAnimationFrame(id)
  }, [q, files])

  const go = (delta: number) => {
    const list = hits()
    if (!list.length) return
    const next = (index + delta + list.length) % list.length
    list.forEach((el) => el.classList.remove('current'))
    list[next].classList.add('current')
    list[next].scrollIntoView({ block: 'center' })
    setCount(list.length)
    setIndex(next)
  }
  return { active, open: () => setActive(true), close: () => setActive(false), query, setQuery, q, count, index, go }
}

export type Find = ReturnType<typeof useFind>
