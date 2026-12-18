import { useEffect, useMemo, useState } from 'react'
import type { FileChange, FileSource } from '../../../shared/types/index.ts'
import { api } from '../../lib/api'
import { gapsOf, splitLines } from '../../lib/gaps'

/** Lines shown per click on ↑ / ↓. */
export const STEP = 20
type Reveal = Record<number, { top: number; bottom: number }>
export type GapCtx = ReturnType<typeof useGaps>

/** Unchanged lines between hunks, loaded from the whole file when asked for. */
export function useGaps(file: FileChange, source: FileSource | undefined, whole: boolean) {
  const hasSource = !!source
  const gaps = useMemo(() => (hasSource ? gapsOf(file) : null), [file, hasSource])
  const [text, setText] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [reveal, setReveal] = useState<Reveal>({})

  const load = async () => {
    if (text) return text
    if (!source) return null
    setLoading(true)
    try {
      const t = splitLines(await api.fileText(source, file.path))
      setText(t)
      setError(null)
      return t
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      return null
    } finally {
      setLoading(false)
    }
  }
  const length = (i: number, t = text) => {
    const g = gaps?.[i]
    if (!g) return 0
    if (g.end !== null) return Math.max(0, g.end - g.start + 1)
    return t ? Math.max(0, t.length - g.start + 1) : null
  }
  const expand = async (i: number, how: 'up' | 'down' | 'all') => {
    const t = await load()
    if (!t) return
    setReveal((r) => {
      const cur = r[i] ?? { top: 0, bottom: 0 }
      const len = length(i, t) ?? 0
      const left = len - cur.top - cur.bottom
      const next =
        how === 'all'
          ? { top: cur.top + left, bottom: cur.bottom }
          : how === 'down'
            ? { top: cur.top + Math.min(STEP, left), bottom: cur.bottom }
            : { top: cur.top, bottom: cur.bottom + Math.min(STEP, left) }
      return { ...r, [i]: next }
    })
  }
  // "Whole file": every gap open while it is on; off, the diff is back as it was.
  useEffect(() => {
    if (!whole || text || !source) return
    let live = true
    api.fileText(source, file.path).then(
      (t) => live && setText(splitLines(t)),
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the switch flips
  }, [whole])
  const shownReveal = useMemo<Reveal>(
    () =>
      whole && text && gaps
        ? Object.fromEntries(gaps.map((_, i) => [i, { top: length(i, text) ?? 0, bottom: 0 }]))
        : reveal,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- length depends on gaps and text only
    [whole, text, gaps, reveal],
  )
  return { gaps, text, error, loading, reveal: shownReveal, length, expand }
}
