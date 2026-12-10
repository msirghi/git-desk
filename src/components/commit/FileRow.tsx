// One file in the commit dialog: a checkbox, and for a file with several hunks, the
// hunks themselves, to commit only some of them.
import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Minus } from 'lucide-react'
import type { FileChange } from '../../../shared/types.ts'
import { cx } from '../../lib/format'
import { FileIcon } from '../../ui'
import { splittable } from './useCommitForm'

function Box({ state }: { state: 'on' | 'off' | 'some' }) {
  return (
    <span
      className={cx(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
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
          className={cx('rounded p-0.5 text-ink3 hover:text-ink', !parts && 'invisible')}
          onClick={() => setOpen(!open)}
          title="Pick hunks"
        >
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 text-[13px]">
          <Box state={state} />
          <input type="checkbox" className="sr-only" checked={picked} onChange={onToggle} />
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
                  <Box state={on ? 'on' : 'off'} />
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => onToggleHunk(h.header)} />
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
