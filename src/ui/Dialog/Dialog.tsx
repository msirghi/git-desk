// A dialog: drawn over the page (in <body>, so no sticky header can cover it), a dimmed
// backdrop that closes it on click, and the keyboard rules of useDialog.
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '../../lib/format'
import { useDialog } from '../../lib/useDialog'

const OVERLAY = {
  center: 'grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/40 p-4',
  side: 'flex justify-end bg-black/30',
  top: 'bg-black/30 p-4 pt-[12vh]',
}

export function Dialog({
  label,
  onClose,
  className,
  place = 'center',
  children,
}: {
  /** What the dialog is, for screen readers. */
  label: string
  onClose: () => void
  className?: string
  place?: keyof typeof OVERLAY
  children: ReactNode
}) {
  const ref = useDialog(onClose)
  return createPortal(
    <div className={cx('fixed inset-0 z-50', OVERLAY[place])} onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cx('outline-none', className)}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}
