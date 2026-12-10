// "Into origin/main": what merging this branch would do, worked out before the pull request.
// How far the two moved apart, the files both sides changed, and the ones that would conflict.
import { useEffect, useState } from 'react'
import { CircleCheck, GitMerge, Loader2, TriangleAlert } from 'lucide-react'
import type { MergePreview, RepoSummary } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { errorText } from '../../lib/notify'

function Files({ title, files, tone }: { title: string; files: string[]; tone?: 'bad' }) {
  if (!files.length) return null
  return (
    <div className="mt-2">
      <p className={`text-[12px] ${tone === 'bad' ? 'text-del' : 'text-ink2'}`}>{`${title} (${files.length})`}</p>
      <ul className="mt-0.5 max-h-32 overflow-y-auto font-mono text-[12px]">
        {files.slice(0, 200).map((f) => (
          <li key={f} className="truncate">
            {f}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function MergePreviewCard({
  repo,
  version,
  onCompare,
}: {
  repo: RepoSummary
  version: number
  onCompare: (from: string, to: string) => void
}) {
  const [p, setP] = useState<MergePreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api.mergePreview(repo.id).then(setP, (e) => setError(errorText(e)))
  }, [repo.id, version])

  if (error) return null
  if (!p)
    return (
      <div className="mb-5 flex items-center gap-2 text-[13px] text-ink2">
        <Loader2 size={14} className="animate-spin" /> Working out the merge into the base…
      </div>
    )
  if (p.onBase || !p.fork) return null
  const conflicts = p.conflicts ?? []
  const quiet = !p.behind && !conflicts.length
  return (
    <section aria-label="Merge preview" className="mb-6 rounded-xl border border-line px-4 py-3">
      <h3 className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
        <GitMerge size={15} className="text-acc" />
        {`Into ${p.base}`}
        {conflicts.length ? (
          <span className="inline-flex items-center gap-1 text-[12px] font-normal text-del">
            <TriangleAlert size={13} />{' '}
            {`${conflicts.length} ${conflicts.length === 1 ? 'file' : 'files'} would conflict`}
          </span>
        ) : p.conflicts ? (
          <span className="inline-flex items-center gap-1 text-[12px] font-normal text-add">
            <CircleCheck size={13} /> Merges cleanly
          </span>
        ) : null}
      </h3>
      <p className="mt-1 text-[13px] text-ink2">
        {`${p.ahead} ${p.ahead === 1 ? 'commit goes' : 'commits go'} in, ${p.mine.length} ${p.mine.length === 1 ? 'file' : 'files'} changed (uncommitted included). `}
        {p.behind
          ? `${p.base} moved on by ${p.behind} ${p.behind === 1 ? 'commit' : 'commits'} since you left it, in ${p.theirs.length} ${p.theirs.length === 1 ? 'file' : 'files'}.`
          : `${p.base} hasn't moved since you left it.`}
      </p>
      {!quiet && (
        <>
          <Files title="Would conflict (the commits only)" files={conflicts} tone="bad" />
          <Files title="Changed on both sides" files={p.both.filter((f) => !conflicts.includes(f))} />
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
        <button className="text-acc hover:underline" onClick={() => onCompare(p.fork!, '')}>
          See what goes in
        </button>
        {p.behind > 0 && (
          <button className="text-acc hover:underline" onClick={() => onCompare(p.fork!, p.base)}>
            {`See what changed on ${p.base}`}
          </button>
        )}
      </div>
    </section>
  )
}
