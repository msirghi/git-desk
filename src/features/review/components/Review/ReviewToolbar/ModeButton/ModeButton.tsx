import { type ReactNode } from 'react'

import { cx } from '../../../../../../lib/format'

interface ModeButtonProps {
  active: boolean
  onClick: () => void
  title: string
  children: ReactNode
}

export function ModeButton({ active, onClick, title, children }: ModeButtonProps) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cx('rounded px-1.5 py-1', active ? 'bg-sunken text-ink' : 'text-ink3 hover:text-ink2')}
    >
      {children}
    </button>
  )
}
