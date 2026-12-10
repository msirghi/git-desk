// One search over every repository's history. ⌘K focuses it; ↑ ↓ Enter picks a commit.
import { useEffect, useRef, useState } from 'react'
import { Command, GitBranch, Loader2, Search } from 'lucide-react'
import type { CommitHit } from '../../shared/types.ts'
import { api } from '../lib/api'
import { ago } from '../lib/time'
import { cx, short } from '../lib/format'

export function GlobalSearch({ onPick }: { onPick: (hit: CommitHit) => void }) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<CommitHit[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const q = query.trim()
    if (!q) return
    let stale = false
    const timer = setTimeout(() => {
      api
        .search(q)
        .then((h) => !stale && (setHits(h), setActive(0)))
        .catch(() => !stale && setHits([]))
        .finally(() => !stale && setLoading(false))
    }, 180)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query])

  const pick = (hit: CommitHit) => {
    onPick(hit)
    setQuery('')
    input.current?.blur()
  }

  return (
    <div className="relative mt-6">
      <Search size={18} className="absolute top-[26px] left-4 -translate-y-1/2 text-ink3" />
      <input
        ref={input}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setLoading(!!e.target.value.trim())
          if (!e.target.value.trim()) setHits([])
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, hits.length - 1))
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          }
          if (e.key === 'Enter' && hits[active]) pick(hits[active])
          if (e.key === 'Escape') setQuery('')
        }}
        placeholder="Find a commit in any repository — paste a hash or type a message"
        className="h-[52px] w-full rounded-xl border border-line2 bg-surface pr-20 pl-12 text-[15px] outline-none focus:border-acc focus:ring-4 focus:ring-acc/15"
      />
      <span className="absolute top-[26px] right-4 flex -translate-y-1/2 items-center gap-0.5 rounded-md border border-line2 px-1.5 py-0.5 text-[11px] text-ink3">
        <Command size={11} />K
      </span>

      {query.trim() && (
        <div className="absolute inset-x-0 top-[58px] z-20 max-h-[60vh] overflow-y-auto rounded-xl border border-line bg-surface shadow-xl">
          {loading && !hits.length && (
            <div className="flex items-center gap-2 px-4 py-4 text-[13px] text-ink2">
              <Loader2 size={14} className="animate-spin" /> Searching…
            </div>
          )}
          {!loading && !hits.length && (
            <div className="px-4 py-4 text-[13px] text-ink2">No commit matches “{query}”.</div>
          )}
          {hits.map((h, i) => (
            <button
              key={h.repoId + h.commit.hash}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(h)}
              className={cx('flex w-full items-center gap-3 px-4 py-2.5 text-left', i === active && 'bg-acc-soft')}
            >
              <span className="w-16 shrink-0 font-mono text-[12px] text-acc">{short(h.commit.hash)}</span>
              <span className="min-w-0 flex-1 truncate">{h.commit.message}</span>
              <span className="shrink-0 text-[12px] text-ink3">{ago(h.commit.date)}</span>
              <span className="shrink-0 rounded bg-sunken px-1.5 py-px text-[12px] text-ink2">{h.repoName}</span>
              <span
                className={cx(
                  'flex w-20 shrink-0 items-center justify-end gap-1 text-[12px] text-acc',
                  i === active ? 'visible' : 'invisible',
                )}
              >
                <GitBranch size={13} /> Branch ↵
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
