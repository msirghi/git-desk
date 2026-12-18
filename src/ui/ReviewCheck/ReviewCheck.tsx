import { Check } from 'lucide-react'
import { cx } from '../../lib/format'

export function ReviewCheck({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  return (
    <button
      aria-pressed={checked}
      aria-keyshortcuts="v"
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      className={cx(
        'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors',
        checked ? 'border-add bg-add-soft text-add' : 'border-line2 text-ink2 hover:bg-sunken',
      )}
    >
      <span
        className={cx(
          'grid size-3.5 place-items-center rounded-[3px] border',
          checked ? 'border-add bg-add text-surface' : 'border-ink3',
        )}
      >
        {checked && <Check size={10} strokeWidth={3} />}
      </span>
      Viewed
    </button>
  )
}
