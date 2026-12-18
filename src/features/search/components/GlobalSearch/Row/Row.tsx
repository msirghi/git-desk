import { cx } from '../../../../../lib/format'

interface RowProps {
  active: boolean
  i: number
  onHover: () => void
  onClick: () => void
  children: React.ReactNode
}

export function Row({ active, i, onHover, onClick, children }: RowProps) {
  return (
    <button
      id={`search-option-${i}`}
      role="option"
      aria-selected={active}
      tabIndex={-1}
      onMouseEnter={onHover}
      onClick={onClick}
      className={cx('flex w-full min-w-0 items-center gap-3 px-4 py-2.5 text-left', active && 'bg-acc-soft')}
    >
      {children}
    </button>
  )
}
