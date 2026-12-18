import { type ReactNode } from 'react'

/** The line with what was searched for marked. */
export function Mark({
  text,
  q,
  regex,
  caseSensitive,
}: {
  text: string
  q: string
  regex: boolean
  caseSensitive: boolean
}) {
  const t = text.trimStart()
  let re: RegExp
  try {
    re = new RegExp(regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), caseSensitive ? 'g' : 'gi')
  } catch {
    // a regular expression still being typed: the line unmarked
    return <>{t}</>
  }
  const parts: ReactNode[] = []
  let last = 0
  for (const m of t.matchAll(re)) {
    if (!m[0]) break
    parts.push(
      t.slice(last, m.index),
      <mark key={m.index} className="rounded-sm bg-warn-soft text-ink">
        {m[0]}
      </mark>,
    )
    last = m.index! + m[0].length
  }
  parts.push(t.slice(last))
  return <>{parts}</>
}
