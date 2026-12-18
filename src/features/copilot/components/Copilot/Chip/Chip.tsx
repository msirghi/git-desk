import { cx } from '../../../../../lib/format'

/** A small on/off chip, for the switches under the task. */
interface ChipProps {
  on: boolean
  onChange: (v: boolean) => void
  icon: React.ReactNode
  label: string
  tip: string
}

export function Chip({ on, onChange, icon, label, tip }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      title={tip}
      data-tip-info
      className={cx(
        'inline-flex h-6 items-center gap-1 rounded-md px-2 text-[12px]',
        on ? 'bg-acc-soft text-acc' : 'text-ink3 hover:bg-sunken hover:text-ink2',
      )}
    >
      {icon} {label}
    </button>
  )
}
