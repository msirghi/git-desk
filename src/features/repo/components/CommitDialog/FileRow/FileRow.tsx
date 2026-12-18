// One file in the commit dialog: a checkbox, and for a file with several hunks, the
// hunks themselves, to commit only some of them.
import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Minus } from 'lucide-react'
import type { FileChange } from '../../../../../../shared/types/index.ts'
import { cx } from '../../../../../lib/format'
import { FileIcon } from '../../../../../ui'
import { splittable } from '../useCommitForm'

function Box({ state }: { state: 'on' | 'off' | 'some' }) {
  return (
    <span
      aria-hidden
      className={cx(
        // the real checkbox is hidden just before it: its keyboard focus shows here
        'flex h-4 w-4 shrink-0 items-center justify-center rounded border peer-focus-visible:ring-2 peer-focus-visible:ring-acc peer-focus-visible:ring-offset-1',
        state === 'off' ? 'border-line2' : 'border-acc bg-acc text-white',
      )}
    >
      {state === 'on' && <Check size={11} strokeWidth={3} />}
      {state === 'some' && <Minus size={11} strokeWidth={3} />}
    </span>
  )
}

/** What the hunk does, in one line: the first added line (or removed, when it only removes). */
const preview = (h: FileChange['hunks'][number]) => {
  const pick = (t: string) => h.lines.find((l) => l.type === t && l.text.trim())
  const l = pick('add') ?? pick('del')
  return l ? `${l.type === 'add' ? '+' : '−'} ${l.text.trim()}` : h.header
}

export function FileRow({
  file,
  picked,
  skipped,
  onToggle,
  onToggleHunk,
}: {
  file: FileChange
  picked: boolean
  skipped: string[]
  onToggle: () => void
  onToggleHunk: (header: string) => void
}) {
  const [open, setOpen] = useState(false)
  const parts = splittable(file)
  const state = !picked ? 'off' : skipped.length ? 'some' : 'on'
  return (
    <li>
      <div className="flex items-center gap-1 px-2 hover:bg-sunken">
        <button
          tabIndex={-1}
          className={cx('rounded p-0.5 text-ink3 hover:text-ink', !parts && 'invisible')}
          onClick={() => setOpen(!open)}
          title="Pick hunks (→ on the file)"
          aria-label={`Pick hunks of ${file.path}`}
          aria-expanded={open}
        >
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 text-[13px]">
          <input
            type="checkbox"
            data-nav
            className="peer sr-only"
            checked={picked}
            onChange={onToggle}
            aria-label={`${file.path}${state === 'some' ? `, ${file.hunks.length - skipped.length} of ${file.hunks.length} hunks` : ''}`}
            aria-expanded={parts ? open : undefined}
            onKeyDown={(e) => {
              // → shows the hunks, ← hides them
              if (!parts) return
              const want = e.key === 'ArrowRight' ? true : e.key === 'ArrowLeft' ? false : null
              if (want === null || want === open) return
              e.preventDefault()
              setOpen(want)
            }}
          />
          <Box state={state} />
          <FileIcon status={file.status} />
          <span className="min-w-0 flex-1 truncate font-mono text-[12px]" title={file.path}>
            {file.path}
          </span>
          {parts && state === 'some' && (
            <span className="text-[11px] text-ink3">
              {file.hunks.length - skipped.length} of {file.hunks.length} hunks
            </span>
          )}
          {file.reviewed && <span className="text-[11px] text-add">viewed</span>}
        </label>
      </div>
      {open && parts && (
        <ul className="mb-1 ml-9 border-l border-line pl-2">
          {file.hunks.map((h) => {
            const on = picked && !skipped.includes(h.header)
            return (
              <li key={h.header}>
                <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[12px] hover:bg-sunken">
                  <input
                    type="checkbox"
                    data-nav
                    className="peer sr-only"
                    checked={on}
                    onChange={() => onToggleHunk(h.header)}
                    aria-label={`Hunk ${/@@ (.*?) @@/.exec(h.header)?.[1] ?? ''}: ${preview(h)}`}
                  />
                  <Box state={on ? 'on' : 'off'} />
                  <span className="shrink-0 font-mono text-[11px] text-ink3">{/@@ (.*?) @@/.exec(h.header)?.[1]}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{preview(h)}</span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}
