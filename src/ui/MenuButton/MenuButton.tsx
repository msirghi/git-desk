// A button that opens a small menu under it. What is in the menu stays mounted while it is
// closed, so a dialog one of its items opened lives on after the menu closes.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cx } from '../../lib/format'

/** A menu row: an icon and a label. Items that open a dialog use it as their className. */
export const MENU_ITEM =
  'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-sunken [&>svg]:shrink-0 [&>svg]:text-ink3'

export function MenuButton({
  label,
  title,
  icon,
  children,
  align = 'right',
  width = 'w-60',
  buttonClassName,
}: {
  /** Shown on the button; leave it out for an icon alone. */
  label?: string
  title: string
  icon: ReactNode
  children: ReactNode
  align?: 'left' | 'right'
  width?: string
  /** Extra classes for the button, e.g. to match the size of the buttons beside it. */
  buttonClassName?: string
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={title}
        aria-label={label ? undefined : title}
        className={cx(
          'flex h-7 shrink-0 items-center gap-1 rounded-md text-[12px] font-medium',
          label ? 'px-2' : 'w-7 justify-center',
          open ? 'bg-sunken text-ink' : 'text-ink3 hover:bg-sunken hover:text-ink',
          buttonClassName,
        )}
      >
        {icon}
        {label}
      </button>
      <div
        role="menu"
        hidden={!open}
        // any item closes the menu; a toggle (aria-checked) leaves it open to flip another
        onClick={(e) => {
          const item = (e.target as HTMLElement).closest('[role^="menuitem"]')
          if (item && item.getAttribute('role') === 'menuitem') setOpen(false)
        }}
        className={cx(
          'absolute top-full z-30 mt-1 rounded-lg border border-line bg-surface p-1 shadow-lg',
          align === 'right' ? 'right-0' : 'left-0',
          width,
        )}
      >
        {children}
      </div>
    </div>
  )
}

/** An on/off row in a menu, with a check when on and its key on the right. */
export function MenuToggle({
  on,
  onChange,
  icon,
  label,
  shortcut,
}: {
  on: boolean
  onChange: () => void
  icon: ReactNode
  label: string
  shortcut?: string
}) {
  return (
    <button role="menuitemcheckbox" aria-checked={on} onClick={onChange} className={MENU_ITEM}>
      {icon}
      <span className="flex-1">{label}</span>
      {shortcut && <kbd className="font-mono text-[11px] text-ink3">{shortcut}</kbd>}
      <Check size={14} className={cx('!text-acc', !on && 'invisible')} />
    </button>
  )
}

export function MenuLine() {
  return <div role="separator" className="my-1 h-px bg-line" />
}
