// The unchanged lines between hunks, so they can be shown on request: "gap" i is the
// run of lines before hunk i (the last one is after the final hunk).
import type { DiffLine, FileChange, Hunk } from '../../shared/types/index.ts'

export interface Gap {
  /** First and last new-side line number, inclusive; `end` is null for "to the end of the file". */
  start: number
  end: number | null
  /** oldNo = newNo + delta inside the gap. */
  delta: number
}

const HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/

function range(h: Hunk) {
  const m = HEADER.exec(h.header)
  if (!m) return null
  return {
    oldStart: +m[1],
    oldCount: m[2] === undefined ? 1 : +m[2],
    newStart: +m[3],
    newCount: m[4] === undefined ? 1 : +m[4],
  }
}

/** Gaps of a file, or null when lines around changes can't be shown (new, deleted, odd headers). */
export function gapsOf(file: FileChange): Gap[] | null {
  if (file.status === 'added' || file.status === 'deleted' || file.binary || !file.hunks.length) return null
  const ranges = file.hunks.map(range)
  if (ranges.some((r) => !r)) return null
  const gaps: Gap[] = []
  let next = 1
  let delta = 0
  for (const r of ranges as NonNullable<ReturnType<typeof range>>[]) {
    delta = r.oldStart - r.newStart
    gaps.push({ start: next, end: r.newStart - 1, delta })
    next = r.newStart + r.newCount
    delta = r.oldStart + r.oldCount - next
  }
  gaps.push({ start: next, end: null, delta })
  return gaps
}

/** Context lines for new-side numbers [from, to] of the file text. */
export function contextLines(text: string[], from: number, to: number, delta: number): DiffLine[] {
  const out: DiffLine[] = []
  for (let n = from; n <= Math.min(to, text.length); n++)
    out.push({ type: 'ctx', newNo: n, oldNo: n + delta, text: text[n - 1] })
  return out
}

/** File text as lines, without the empty one after a final newline. */
export function splitLines(text: string): string[] {
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  return lines.map((l) => l.replace(/\r$/, ''))
}
