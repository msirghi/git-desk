import { type ReactNode } from 'react'
import { cx } from '../../../../../lib/format'

export function ModeTab({
  on,
  onClick,
  title,
  children,
}: {
  on: boolean
  onClick: () => void
  title: string
  children: ReactNode
}) {
  return (
    <button
      role="tab"
      aria-selected={on}
      onClick={onClick}
      title={title}
      className={cx(
        'inline-flex h-6 items-center gap-1 rounded px-2 text-[12px] font-medium',
        on ? 'bg-surface text-ink ring-1 ring-line2' : 'text-ink3 hover:text-ink2',
      )}
    >
      {children}
    </button>
  )
}
