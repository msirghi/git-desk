import { useState } from 'react'
import type { Commit, RebaseStep } from '../../../../../shared/types/index.ts'

export type Row = RebaseStep & { subject: string }

/** The plan, oldest commit first (the order git applies them). */
export function useRebasePlan(commits: Commit[]) {
  const [rows, setRows] = useState<Row[]>(() =>
    commits.toReversed().map((c) => ({ hash: c.hash, action: 'pick', subject: c.message })),
  )
  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const move = (from: number, to: number) =>
    setRows((r) => {
      if (to < 0 || to >= r.length || from === to) return r
      const next = [...r]
      const [x] = next.splice(from, 1)
      next.splice(to, 0, x)
      return next
    })
  const kept = rows.filter((r) => r.action !== 'drop')
  const problem = !kept.length
    ? 'Keep at least one commit'
    : kept[0].action === 'squash' || kept[0].action === 'fixup'
      ? 'The first kept commit cannot be squashed into the one before it'
      : rows.some((r) => r.action === 'reword' && !r.message?.trim())
        ? 'Write the new message for every reworded commit'
        : null
  const changed = rows.some((r, i) => r.action !== 'pick' || r.hash !== commits[commits.length - 1 - i].hash)
  return { rows, set, move, problem, changed }
}
