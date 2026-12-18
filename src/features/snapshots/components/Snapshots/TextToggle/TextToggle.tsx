import { cx } from '../../../../../lib/format'

/** Two or three words to switch between, like tabs inside a panel. */
export function TextToggle<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: [T, string][]
}) {
  return (
    <div role="tablist" className="inline-flex rounded-md border border-line2 p-0.5 text-[12px]">
      {options.map(([v, label]) => (
        <button
          key={v}
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={cx('rounded px-2 py-0.5', value === v ? 'bg-sunken text-ink' : 'text-ink2 hover:text-ink')}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
