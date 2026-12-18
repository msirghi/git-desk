import type { ReactNode } from 'react'
import { cx } from '../../lib/format'

export function Count({ children, tone }: { children: ReactNode; tone: 'warn' | 'acc' | 'muted' }) {
  return (
    <span
      className={cx(
        'rounded px-1.5 py-px text-[11px] font-semibold tabular-nums',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'acc' && 'bg-acc-soft text-acc',
        tone === 'muted' && 'bg-sunken text-ink2',
      )}
    >
      {children}
    </span>
  )
}
