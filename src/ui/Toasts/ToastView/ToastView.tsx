import { useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import type { Toast } from '../../../lib/notify'

/** How long a toast stays: longer for errors and for a toast that holds several messages. */
const toastMs = (t: Toast) => Math.min(t.tone === 'error' ? 10_000 : 5_000 + (t.items.length - 1) * 1_500, 12_000)
/** Lines shown in a grouped toast; the rest are counted. */
const TOAST_LINES = 5

export function ToastView({ toast: t, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  // stays while the pointer is on it, and starts its time again when it grows
  const [held, setHeld] = useState(false)
  const dismiss = useRef(onDismiss)
  useEffect(() => {
    dismiss.current = onDismiss
  })
  useEffect(() => {
    if (held) return
    const timer = setTimeout(() => dismiss.current(), toastMs(t))
    return () => clearTimeout(timer)
  }, [held, t])
  const many = t.items.length > 1
  const shown = t.items.slice(-TOAST_LINES)
  return (
    <div
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      className="pointer-events-auto flex max-w-md items-start gap-2 rounded-lg border border-line bg-surface py-2.5 pr-2 pl-3.5 text-[13px] shadow-lg"
    >
      {t.tone === 'error' ? (
        <CircleAlert size={15} className="mt-px shrink-0 text-del" />
      ) : (
        <CircleCheck size={15} className="mt-px shrink-0 text-add" />
      )}
      {many ? (
        <ul className="min-w-0 flex-1 space-y-1">
          {t.items.length > TOAST_LINES && (
            <li className="text-[12px] text-ink3">{t.items.length - TOAST_LINES} more before these</li>
          )}
          {shown.map((line, i) => (
            <li key={i} className="leading-snug">
              {line}
            </li>
          ))}
        </ul>
      ) : (
        <span className="min-w-0 flex-1">{t.items[0]}</span>
      )}
      <button
        onClick={onDismiss}
        aria-label="Close"
        className="-my-0.5 grid h-6 w-6 shrink-0 place-items-center rounded text-ink3 hover:bg-sunken hover:text-ink"
      >
        <X size={13} />
      </button>
    </div>
  )
}
