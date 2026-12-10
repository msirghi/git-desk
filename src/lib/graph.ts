// Lanes of the commit graph: for every commit (newest first), its column and the lines
// that pass through its row, so branches and merges can be drawn row by row.
export interface GraphRow {
  col: number
  /** Lines from the top of the row: [from column at the top, to column at the bottom]. */
  through: [number, number][]
  /** Lines coming into the node from above. */
  into: number[]
  /** Lines from the node to the bottom of the row (its parents). */
  out: number[]
  width: number
}

export function graphRows(commits: { hash: string; parents: string[] }[]): GraphRow[] {
  let lanes: (string | null)[] = []
  return commits.map((c) => {
    const before = lanes
    let col = before.indexOf(c.hash)
    const after = before.map((h) => (h === c.hash ? null : h))
    if (col < 0) {
      col = after.indexOf(null)
      if (col < 0) col = after.length
    }
    const [first, ...rest] = c.parents
    // A parent already followed by another lane: join it there instead of doubling it.
    after[col] = first && !after.includes(first) ? first : null
    for (const p of rest) {
      if (after.includes(p)) continue
      const free = after.indexOf(null)
      if (free >= 0) after[free] = p
      else after.push(p)
    }
    while (after.length && after.at(-1) === null) after.pop()

    const into: number[] = []
    const through: [number, number][] = []
    before.forEach((h, i) => {
      if (h === null) return
      if (h === c.hash) into.push(i)
      else through.push([i, after.indexOf(h)])
    })
    const out = c.parents.map((p) => after.indexOf(p)).filter((j) => j >= 0)
    lanes = after
    return { col, through, into, out, width: Math.max(before.length, after.length, col + 1) }
  })
}
