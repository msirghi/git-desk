import type { ButtonHTMLAttributes } from 'react'
import { cx } from '../../lib/format'

type ButtonKind = 'primary' | 'secondary' | 'ghost'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: ButtonKind
}

export function Button({ kind = 'secondary', children, className, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium whitespace-nowrap transition-colors disabled:cursor-default disabled:opacity-50',
        kind === 'primary' && 'bg-acc text-white hover:opacity-90',
        kind === 'secondary' && 'border border-line2 bg-surface text-ink hover:bg-sunken',
        kind === 'ghost' && 'text-ink2 hover:bg-sunken hover:text-ink',
        className,
      )}
    >
      {children}
    </button>
  )
}
