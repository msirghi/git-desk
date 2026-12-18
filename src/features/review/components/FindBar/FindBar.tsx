// Find text in every diff of the review: the files with hits open, hits are marked, and
// Enter / ⇧Enter step through them.
import { useEffect, useRef } from 'react'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import type { Find } from '../../hooks/useFind'

export function FindBar({ find }: { find: Find }) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.select(), [])
  return (
    <div className="flex min-w-0 items-center gap-1 rounded-md border border-acc/60 bg-surface pr-1 pl-2">
      <Search size={13} className="shrink-0 text-ink3" />
      <input
        ref={input}
        autoFocus
        value={find.query}
        onChange={(e) => find.setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            find.go(e.shiftKey ? -1 : 1)
          }
          if (e.key === 'Escape') find.close()
        }}
        placeholder="Find in the diffs"
        className="h-7 w-40 min-w-0 bg-transparent text-[13px] outline-none"
      />
      <span className="shrink-0 text-[11px] text-ink3 tabular-nums">
        {find.q ? (find.count ? `${find.index + 1 || '–'} of ${find.count}` : 'no hits') : ''}
      </span>
      <button className="rounded p-0.5 text-ink3 hover:text-ink" onClick={() => find.go(-1)} title="Previous (⇧↵)">
        <ChevronUp size={14} />
      </button>
      <button className="rounded p-0.5 text-ink3 hover:text-ink" onClick={() => find.go(1)} title="Next (↵)">
        <ChevronDown size={14} />
      </button>
      <button className="rounded p-0.5 text-ink3 hover:text-ink" onClick={find.close} title="Close (Esc)">
        <X size={14} />
      </button>
    </div>
  )
}
