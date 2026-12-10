/** Same order as the tree: at every level, folders before files, then by name. */
export function treeOrder(a: string, b: string): number {
  const pa = a.split('/')
  const pb = b.split('/')
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    const aDir = i < pa.length - 1
    const bDir = i < pb.length - 1
    if (aDir !== bDir) return aDir ? -1 : 1
    if (pa[i] !== pb[i]) return pa[i].localeCompare(pb[i])
  }
  return pa.length - pb.length
}

/** Case-insensitive match on the whole path; "spec ts" matches both words. */
export function matchesFilter(path: string, filter: string): boolean {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean)
  const p = path.toLowerCase()
  return words.every((w) => p.includes(w))
}
