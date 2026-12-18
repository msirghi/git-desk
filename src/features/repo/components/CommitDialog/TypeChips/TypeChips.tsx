// Conventional Commit types as buttons under the message; the files' guess first.
import type { CommitStyle } from '../../../../../../shared/types/index.ts'
import { cx } from '../../../../../lib/format'
import { CONVENTIONAL, withType } from '../commitStyle'

export function TypeChips({
  style,
  guess,
  message,
  scope,
  onChange,
}: {
  style: CommitStyle
  guess: string | null
  message: string
  /** The ticket, when it goes in the scope. */
  scope?: string | null
  onChange: (m: string) => void
}) {
  const current = CONVENTIONAL.exec(message.split('\n')[0])?.[1]
  const types = guess ? [guess, ...style.types.filter((t) => t !== guess)] : style.types
  return (
    <div role="group" aria-label="Commit type" className="mt-2 flex flex-wrap items-center gap-1">
      {types.map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={current === t}
          onClick={() => onChange(withType(message, t, scope))}
          title={t === guess ? 'What the picked files look like' : undefined}
          className={cx(
            'h-6 rounded-full border px-2 font-mono text-[11px]',
            current === t
              ? 'border-acc bg-acc-soft text-acc'
              : t === guess
                ? 'border-acc/50 text-acc hover:bg-acc-soft'
                : 'border-line2 text-ink2 hover:bg-sunken',
          )}
        >
          {t}
        </button>
      ))}
    </div>
  )
}
