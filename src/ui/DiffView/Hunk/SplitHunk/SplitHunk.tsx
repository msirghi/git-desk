import { Fragment } from 'react'
import { cx } from '../../../../lib/format'
import type { HunkProps, Line } from '../../types'
import { Below } from '../Below'
import { Code } from '../Code'
import { Gutter } from '../Gutter'
import { rowTone } from '../rowTone'

export function SplitHunk({ path, lines, code, annotations }: HunkProps) {
  // pair deletions with the additions that follow them
  const rows: { left?: Line; right?: Line }[] = []
  let i = 0
  while (i < lines.length) {
    if (lines[i].type === 'ctx') {
      rows.push({ left: lines[i], right: lines[i] })
      i++
      continue
    }
    const dels: Line[] = []
    const adds: Line[] = []
    while (i < lines.length && lines[i].type === 'del') dels.push(lines[i++])
    while (i < lines.length && lines[i].type === 'add') adds.push(lines[i++])
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) rows.push({ left: dels[k], right: adds[k] })
  }
  const start = (l: Line | undefined) =>
    l && annotations?.onComment ? () => annotations.onComment!(path, l) : undefined
  const open = annotations?.onOpen && ((n: number) => annotations.onOpen!(path, n))
  const cell = (l: Line | undefined, side: 'left' | 'right') => {
    const html = code(l)
    return (
      <>
        <Gutter
          n={side === 'left' ? l?.oldNo : l?.newNo}
          onClick={start(l)}
          onOpen={side === 'right' ? open : undefined}
          className={l && rowTone[l.type]}
        />
        <Code
          className={cx('pr-4 break-all whitespace-pre-wrap', l ? rowTone[l.type] : 'bg-sunken/60')}
          html={html}
          text={l?.text}
        />
      </>
    )
  }
  return (
    <table className="w-full table-fixed border-collapse">
      <tbody>
        {rows.map((r, k) => (
          <Fragment key={k}>
            <tr>
              {cell(r.left, 'left')}
              <td className="w-px bg-line" />
              {cell(r.right, 'right')}
            </tr>
            {r.left && <Below node={annotations?.below?.(path, r.left)} span={5} />}
            {r.right && r.right !== r.left && <Below node={annotations?.below?.(path, r.right)} span={5} />}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}
