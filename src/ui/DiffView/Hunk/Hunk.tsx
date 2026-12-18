import { useContext, useMemo } from 'react'
import { FindContext, findRanges } from '../../../lib/find'
import { highlightHunk } from '../../../lib/highlight'
import { escapeHtml, markHtml, wordMarks } from '../../../lib/worddiff'
import type { Annotations, Line, Lines } from '../types'
import { SplitHunk } from './SplitHunk'
import { UnifiedHunk } from './UnifiedHunk'

/** One hunk's lines, highlighted, side by side or one column. */
export function Hunk({
  path,
  lines,
  split,
  annotations,
}: {
  path: string
  lines: Lines
  split: boolean
  annotations?: Annotations
}) {
  const find = useContext(FindContext)
  const colored = useMemo(() => {
    const html = highlightHunk(path, lines)
    const marks = wordMarks(lines)
    return new Map(
      lines.map((l, i) => {
        let out = html ? (html[i] ?? '') : escapeHtml(l.text)
        const m = marks.get(l)
        if (m && l.type !== 'ctx') out = markHtml(out, m, l.type)
        if (find) out = markHtml(out, findRanges(l.text, find), 'find')
        return [l, { __html: out }]
      }),
    )
  }, [path, lines, find])
  const code = (l: Line | undefined) => (l ? colored.get(l) : undefined)
  const props = { path, lines, code, annotations }
  return split ? <SplitHunk {...props} /> : <UnifiedHunk {...props} />
}
