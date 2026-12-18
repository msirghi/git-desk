// Word-level changes inside a changed line: a deleted line and the added line that
// replaces it are compared token by token, and the tokens that differ are marked, so
// the eye goes straight to what changed instead of reading both lines.
import type { DiffLine } from '../../shared/types/index.ts'

export type Range = [start: number, end: number]

const TOKEN = /\w+|\s+|[^\w\s]/g
const MAX_TOKENS = 400

function tokens(s: string): string[] {
  return s.match(TOKEN) ?? []
}

/** Changed [start, end) character ranges in a and b, or null when the lines barely match. */
export function diffWords(a: string, b: string): [Range[], Range[]] | null {
  const ta = tokens(a)
  const tb = tokens(b)
  if (ta.length > MAX_TOKENS || tb.length > MAX_TOKENS) return null
  // longest common subsequence of tokens
  const n = ta.length
  const m = tb.length
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = ta[i] === tb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])

  const keepA = new Array<boolean>(n).fill(false)
  const keepB = new Array<boolean>(m).fill(false)
  let same = 0
  for (let i = 0, j = 0; i < n && j < m;) {
    if (ta[i] === tb[j]) {
      keepA[i++] = true
      keepB[j++] = true
      same += ta[i - 1].trim() ? ta[i - 1].length : 0
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  // Almost nothing in common: marking every word is noise, the row colour says enough.
  const size = Math.max(a.trim().length, b.trim().length)
  if (!size || same / size < 0.4) return null
  return [ranges(ta, keepA), ranges(tb, keepB)]
}

function ranges(ts: string[], keep: boolean[]): Range[] {
  const out: Range[] = []
  let pos = 0
  ts.forEach((t, i) => {
    if (!keep[i] && t.trim()) {
      const last = out.at(-1)
      // join neighbours separated only by spaces into one mark
      if (last && /^\s*$/.test(ts.slice(0, i).join('').slice(last[1]))) last[1] = pos + t.length
      else out.push([pos, pos + t.length])
    }
    pos += t.length
  })
  return out
}

/** For every changed line paired with its replacement: the ranges to mark. */
export function wordMarks(lines: DiffLine[]): Map<DiffLine, Range[]> {
  const marks = new Map<DiffLine, Range[]>()
  let i = 0
  while (i < lines.length) {
    if (lines[i].type === 'ctx') {
      i++
      continue
    }
    const dels: DiffLine[] = []
    const adds: DiffLine[] = []
    while (i < lines.length && lines[i].type === 'del') dels.push(lines[i++])
    while (i < lines.length && lines[i].type === 'add') adds.push(lines[i++])
    for (let k = 0; k < Math.min(dels.length, adds.length); k++) {
      const d = diffWords(dels[k].text, adds[k].text)
      if (!d) continue
      if (d[0].length) marks.set(dels[k], d[0])
      if (d[1].length) marks.set(adds[k], d[1])
    }
  }
  return marks
}

const ENTITY: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#x27;': "'",
  '&#39;': "'",
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

/**
 * Wraps the text ranges of highlighted HTML in <span class="word-…">. Offsets count
 * characters of the text, not of the HTML; a mark is closed and reopened around tags
 * so the markup stays well formed.
 */
export function markHtml(html: string, marks: Range[], kind: 'add' | 'del' | 'find'): string {
  if (!marks.length) return html
  const open = `<span class="word-${kind}">`
  let out = ''
  let text = 0
  let r = 0
  let inside = false
  let i = 0
  const sync = () => {
    while (r < marks.length && text >= marks[r][1]) r++
    const want = r < marks.length && text >= marks[r][0] && text < marks[r][1]
    if (want && !inside) out += open
    if (!want && inside) out += '</span>'
    inside = want
  }
  while (i < html.length) {
    if (html[i] === '<') {
      const end = html.indexOf('>', i)
      if (inside) out += '</span>'
      out += html.slice(i, end + 1)
      if (inside) out += open
      i = end + 1
      continue
    }
    sync()
    let ch = html[i]
    if (ch === '&') {
      const end = html.indexOf(';', i)
      const ent = html.slice(i, end + 1)
      if (end > 0 && (ENTITY[ent] || /^&#\d+;$/.test(ent))) ch = ent
    }
    out += ch
    i += ch.length
    text++
  }
  if (inside) out += '</span>'
  return out
}
