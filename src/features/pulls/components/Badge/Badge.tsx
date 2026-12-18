import { cx } from '../../../../lib/format'

interface BadgeProps {
  tone: 'good' | 'bad' | 'muted'
  children: React.ReactNode
}

export function Badge({ tone, children }: BadgeProps) {
  return (
    <span
      className={cx(
        'rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
        tone === 'good' && 'bg-add-soft text-add',
        tone === 'bad' && 'bg-del-soft text-del',
        tone === 'muted' && 'bg-sunken text-ink3',
      )}
    >
      {children}
    </span>
  )
}
