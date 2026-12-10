// Conflict markers in a file, and the file text once every conflict has a choice.
export type Choice = 'ours' | 'theirs' | 'both' | 'both-theirs-first'

export type Segment =
  | { kind: 'text'; lines: string[] }
  | { kind: 'conflict'; ours: string[]; theirs: string[]; oursLabel: string; theirsLabel: string }

export function parseConflicts(text: string): Segment[] {
  const lines = text.split('\n')
  const out: Segment[] = []
  let plain: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const start = /^<{7}(?: (.*))?$/.exec(lines[i])
    if (!start) {
      plain.push(lines[i])
      continue
    }
    const ours: string[] = []
    const theirs: string[] = []
    let j = i + 1
    while (j < lines.length && !/^(={7}|\|{7})( .*)?$/.test(lines[j])) ours.push(lines[j++])
    // diff3 style: skip the common ancestor part
    if (j < lines.length && lines[j].startsWith('|||||||')) while (j < lines.length && !/^={7}$/.test(lines[j])) j++
    j++
    while (j < lines.length && !/^>{7}( .*)?$/.test(lines[j])) theirs.push(lines[j++])
    if (j >= lines.length) {
      // not a well-formed block: keep it as text
      plain.push(...lines.slice(i))
      break
    }
    if (plain.length) out.push({ kind: 'text', lines: plain })
    plain = []
    out.push({
      kind: 'conflict',
      ours,
      theirs,
      oursLabel: start[1] ?? 'ours',
      theirsLabel: lines[j].slice(8) || 'theirs',
    })
    i = j
  }
  if (plain.length) out.push({ kind: 'text', lines: plain })
  return out
}

export function resolved(segments: Segment[], choices: Choice[]): string {
  let k = 0
  const lines: string[] = []
  for (const s of segments) {
    if (s.kind === 'text') lines.push(...s.lines)
    else {
      const c = choices[k++]
      if (c === 'ours') lines.push(...s.ours)
      else if (c === 'theirs') lines.push(...s.theirs)
      else if (c === 'both') lines.push(...s.ours, ...s.theirs)
      else lines.push(...s.theirs, ...s.ours)
    }
  }
  return lines.join('\n')
}
