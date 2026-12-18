import { keys } from '../../../../../../lib/keyLabel'
import { useDialog } from '../../../../../../lib/useDialog'

import { SHORTCUTS } from '../../../../../../components/review/useReviewNav'
import { Kbd } from '../../../Kbd'

interface ShortcutsProps {
  onClose: () => void
}

export function Shortcuts({ onClose }: ShortcutsProps) {
  const ref = useDialog(onClose)
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-label="Keyboard shortcuts"
        tabIndex={-1}
        className="absolute top-9 right-0 z-40 w-80 rounded-xl border border-line bg-surface p-3 shadow-xl outline-none"
      >
        <div className="mb-2 text-[13px] font-semibold">Keyboard shortcuts</div>
        <ul className="space-y-1.5">
          {SHORTCUTS.map(([key, what]) => (
            <li key={key} className="flex items-center justify-between gap-3 text-[12px] text-ink2">
              <span>{what}</span>
              <Kbd>{keys(key)}</Kbd>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
