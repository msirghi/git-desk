import { X } from 'lucide-react'
import type { PullRequest } from '../../../shared/types.ts'
import type { ChecksFilter, PullFilters } from './usePullFilters'

const select =
  'h-8 rounded-md border border-line2 bg-surface px-2 text-[13px] outline-none focus:border-acc disabled:opacity-60'

export function FilterBar({
  all,
  f,
  set,
  active,
  reset,
  repoFixed,
}: {
  all: PullRequest[]
  f: PullFilters
  set: (p: Partial<PullFilters>) => void
  active: boolean
  reset: () => void
  repoFixed?: string
}) {
  const repos = [...new Set(all.map((p) => p.repo))].sort()
  const authors = [...new Set(all.map((p) => p.author))].sort()
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      <select
        value={repoFixed ?? f.repo}
        disabled={!!repoFixed}
        onChange={(e) => set({ repo: e.target.value })}
        aria-label="Repository"
        className={select}
      >
        <option value="">All repositories</option>
        {repos.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <select aria-label="Author" value={f.author} onChange={(e) => set({ author: e.target.value })} className={select}>
        <option value="">Anyone</option>
        {authors.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
      <select
        aria-label="Checks"
        value={f.checks}
        onChange={(e) => set({ checks: e.target.value as ChecksFilter })}
        className={select}
      >
        <option value="any">Any checks</option>
        <option value="failure">Checks failed</option>
        <option value="pending">Checks running</option>
        <option value="success">Checks passed</option>
      </select>
      <label className="flex cursor-pointer items-center gap-2 px-1 text-[13px] text-ink2">
        <input
          type="checkbox"
          className="accent-acc"
          checked={f.drafts}
          onChange={(e) => set({ drafts: e.target.checked })}
        />
        Drafts
      </label>
      {active && (
        <button onClick={reset} className="flex items-center gap-1 text-[12px] text-ink2 hover:text-ink">
          <X size={12} /> Clear filters
        </button>
      )}
    </div>
  )
}
