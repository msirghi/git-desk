import { cx } from '../../../../../lib/format'

interface SegmentedProps<T extends string> {
  label: string
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
}

export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex w-fit rounded-md border border-line2 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            'h-7 rounded px-2.5 text-[12px]',
            value === o.id ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
