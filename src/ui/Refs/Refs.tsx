import { cx } from '../../lib/format'

export function Refs({ refs }: { refs: string[] }) {
  return (
    <>
      {refs.map((ref) => (
        <span
          key={ref}
          className={cx(
            'rounded px-1.5 py-px font-mono text-[11px] whitespace-nowrap',
            ref === 'HEAD' && 'bg-acc text-white',
            ref.startsWith('origin/') && 'bg-sunken text-ink2',
            ref.startsWith('v') && 'bg-warn-soft text-warn',
            ref !== 'HEAD' && !ref.startsWith('origin/') && !ref.startsWith('v') && 'bg-acc-soft text-acc',
          )}
        >
          {ref}
        </span>
      ))}
    </>
  )
}
