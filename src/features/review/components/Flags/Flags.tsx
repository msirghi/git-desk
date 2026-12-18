// "Worth a second look": the red flags in these changes (tests removed, checks silenced,
// dependencies or CI changed, something like a secret, a very large file). Click one to go
// to its file.
import { useState } from 'react'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import type { FileChange } from '../../../../../shared/types/index.ts'
import { FLAG_LABEL, flagsOf, type FlagKind } from '../../../../lib/flags'
import { cx } from '../../../../lib/format'

const SERIOUS: FlagKind[] = ['secret', 'tests', 'suppress', 'focus']

export function Flags({ files, onJump }: { files: FileChange[]; onJump: (path: string) => void }) {
  const [open, setOpen] = useState(false)
  const flags = flagsOf(files)
  if (!flags.length) return null
  const kinds = [...new Set(flags.map((f) => f.kind))].toSorted(
    (a, b) => Number(SERIOUS.includes(b)) - Number(SERIOUS.includes(a)),
  )
  const serious = flags.some((f) => SERIOUS.includes(f.kind))
  return (
    <section
      aria-label="Worth a second look"
      className={cx('mt-4 rounded-lg border px-3 py-2', serious ? 'border-del/40 bg-del-soft' : 'border-line')}
    >
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 text-left text-[13px]">
        <TriangleAlert size={14} className={serious ? 'text-del' : 'text-warn'} />
        <span className="font-medium">Worth a second look</span>
        <span className="min-w-0 flex-1 truncate text-ink2">
          {kinds.map((k) => `${FLAG_LABEL[k]} (${flags.filter((f) => f.kind === k).length})`).join(' · ')}
        </span>
        <ChevronRight size={14} className={cx('shrink-0 text-ink3 transition-transform', open && 'rotate-90')} />
      </button>
      {open && (
        <ul className="mt-2 space-y-0.5 border-t border-line pt-2">
          {kinds.flatMap((k) =>
            flags
              .filter((f) => f.kind === k)
              .map((f, i) => (
                <li key={`${k}${f.path}${f.line ?? ''}${i}`}>
                  <button
                    onClick={() => onJump(f.path)}
                    className="flex w-full items-baseline gap-2 rounded px-1.5 py-1 text-left text-[12px] hover:bg-sunken"
                  >
                    <span className={cx('w-40 shrink-0', SERIOUS.includes(k) ? 'text-del' : 'text-ink2')}>
                      {FLAG_LABEL[k]}
                    </span>
                    <span className="shrink-0 font-mono text-ink">{`${f.path}${f.line ? `:${f.line}` : ''}`}</span>
                    <span className="min-w-0 truncate font-mono text-ink3">{f.text}</span>
                  </button>
                </li>
              )),
          )}
        </ul>
      )}
    </section>
  )
}
