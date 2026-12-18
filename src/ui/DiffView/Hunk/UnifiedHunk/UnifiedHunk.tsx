import { Fragment } from 'react'
import { cx } from '../../../../lib/format'
import type { HunkProps, Line } from '../../types'
import { Below } from '../Below'
import { Code } from '../Code'
import { Gutter } from '../Gutter'
import { rowTone } from '../rowTone'

export function UnifiedHunk({ path, lines, code, annotations }: HunkProps) {
  const start = annotations?.onComment && ((l: Line) => () => annotations.onComment!(path, l))
  const open = annotations?.onOpen && ((n: number) => annotations.onOpen!(path, n))
  return (
    <table className="w-full border-collapse">
      <tbody>
        {lines.map((l, i) => (
          <Fragment key={i}>
            <tr className={cx('group', rowTone[l.type])}>
              <Gutter n={l.oldNo} onClick={start ? start(l) : undefined} />
              <Gutter n={l.newNo} onClick={start ? start(l) : undefined} onOpen={open} />
              <td className={cx('w-4 select-none', l.type === 'add' && 'text-add', l.type === 'del' && 'text-del')}>
                {start ? (
                  <button
                    onClick={start(l)}
                    title="Comment on this line"
                    className="w-full text-left group-hover:hidden"
                  >
                    {l.type === 'add' ? '+' : l.type === 'del' ? '−' : ''}
                  </button>
                ) : l.type === 'add' ? (
                  '+'
                ) : l.type === 'del' ? (
                  '−'
                ) : (
                  ''
                )}
                {start && (
                  <button
                    onClick={start(l)}
                    title="Comment on this line"
                    className="hidden h-4 w-4 items-center justify-center rounded bg-acc text-[11px] leading-none text-white group-hover:flex"
                  >
                    +
                  </button>
                )}
              </td>
              <Code className="pr-4 whitespace-pre" html={code(l)} text={l.text} />
            </tr>
            <Below node={annotations?.below?.(path, l)} span={4} />
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}
