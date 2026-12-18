import { editorName } from '../../../../lib/editor'
import { cx } from '../../../../lib/format'

/** Line number; with comments on, clicking it starts a comment on that line. */
export function Gutter({
  n,
  onClick,
  onOpen,
  className,
}: {
  n?: number
  onClick?: () => void
  onOpen?: (line: number) => void
  className?: string
}) {
  const active = n !== undefined && (onClick || onOpen)
  const title = [onClick && 'Comment on this line', onOpen && `⌥-click: open in ${editorName()}`]
    .filter(Boolean)
    .join(' · ')
  return (
    <td
      onClick={
        active
          ? (e) => {
              if (onOpen && (e.altKey || !onClick)) onOpen(n!)
              else onClick?.()
            }
          : undefined
      }
      title={active ? title : undefined}
      className={cx(
        'w-10 pr-2 text-right text-ink3 select-none',
        active && 'cursor-pointer hover:bg-acc-soft hover:text-acc',
        className,
      )}
    >
      {n ?? ''}
    </td>
  )
}
