import { cx } from '../../../../../lib/format'

interface SegmentedProps {
  options: number[]
  value: number
  label: (n: number) => string
  onChange: (n: number) => void
}

export function Segmented({ options, value, label, onChange }: SegmentedProps) {
  return (
    <div className="flex w-fit flex-wrap rounded-md border border-line2 p-0.5">
      {options.map((n) => (
        <button
          key={n}
          aria-pressed={n === value}
          onClick={() => onChange(n)}
          className={cx(
            'h-7 min-w-9 rounded px-2 text-[12px] tabular-nums',
            n === value ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
          )}
        >
          {label(n)}
        </button>
      ))}
    </div>
  )
}
