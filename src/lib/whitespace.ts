// "Hide whitespace": a removed line and an added line that differ only in spaces or tabs
// become one unchanged line, and blank lines added or removed disappear. Done here on the
// parsed diff, so it works the same for local changes, comparisons and pull requests.
import type { DiffLine, FileChange, Hunk } from '../../shared/types/index.ts'

const squash = (s: string) => s.replace(/\s+/g, '')

function cleanHunk(h: Hunk): Hunk | null {
  const out: DiffLine[] = []
  let i = 0
  const lines = h.lines
  while (i < lines.length) {
    if (lines[i].type === 'ctx') {
      out.push(lines[i++])
      continue
    }
    const dels: DiffLine[] = []
    const adds: DiffLine[] = []
    while (i < lines.length && lines[i].type === 'del') dels.push(lines[i++])
    while (i < lines.length && lines[i].type === 'add') adds.push(lines[i++])
    const d = dels.filter((l) => l.text.trim())
    const a = adds.filter((l) => l.text.trim())
    if (d.length === a.length && d.every((l, k) => squash(l.text) === squash(a[k].text))) {
      // Same code, other indentation: show the new lines as unchanged.
      a.forEach((l, k) => out.push({ type: 'ctx', oldNo: d[k].oldNo, newNo: l.newNo, text: l.text }))
      continue
    }
    out.push(...d, ...a)
  }
  return out.some((l) => l.type !== 'ctx') ? { ...h, lines: out } : null
}

export function hideWhitespace(file: FileChange): FileChange {
  if (!file.hunks.length) return file
  const hunks = file.hunks.map(cleanHunk).filter((h): h is Hunk => !!h)
  const count = (t: DiffLine['type']) => hunks.reduce((n, h) => n + h.lines.filter((l) => l.type === t).length, 0)
  return {
    ...file,
    hunks,
    additions: count('add'),
    deletions: count('del'),
    whitespaceOnly: hunks.length === 0,
  }
}
