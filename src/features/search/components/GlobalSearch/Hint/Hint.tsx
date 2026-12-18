import { cx } from '../../../../../lib/format'

interface HintProps {
  show: boolean
  children: React.ReactNode
}

export function Hint({ show, children }: HintProps) {
  return (
    <span
      className={cx(
        'hidden w-16 shrink-0 items-center justify-end gap-1 text-[12px] text-acc sm:flex',
        show ? 'visible' : 'invisible',
      )}
    >
      {children}
    </span>
  )
}
