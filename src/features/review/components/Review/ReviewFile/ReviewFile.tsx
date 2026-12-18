import { ChevronDown, ChevronRight } from 'lucide-react'

import type { FileChange } from '../../../../../../shared/types.ts'

import { cx } from '../../../../../lib/format'
import { isGenerated } from '../../../../../lib/generated'
import { DiffView, FileIcon, LineStats, ReviewCheck } from '../../../../../ui'

import { Deps } from '../../../../../components/review/Deps'
import { FileTools } from '../../../../../components/review/FileTools'
import { sinceText } from '../../../../../components/review/useLatest'
import { fileId } from '../../../../../components/review/useReviewNav'
import type { ReviewProps } from '../types'
import type { ReviewState } from '../useReview'

interface ReviewFileProps {
  file: FileChange
  review: ReviewState
  options: ReviewProps
}
export function ReviewFile({ file: f, review, options }: ReviewFileProps) {
  const { onViewed, fileActions, source } = options
  const { isOpen, latest, whole, preview, toggleFile, showWhole, showPreview, toggleViewed, split, notes } = review
  const expanded = isOpen(f)
  const dir = f.path.split('/').slice(0, -1).join('/')
  return (
    <section
      key={f.path}
      id={fileId(f.path)}
      className={cx(
        'scroll-mt-[calc(var(--bar-h,3rem)+0.5rem)] rounded-xl border bg-surface transition-colors duration-700',
        latest.latest && latest.fresh(f.path) ? 'border-acc' : onViewed && f.reviewed ? 'border-line' : 'border-line2',
      )}
    >
      <header
        className={cx(
          'sticky top-[var(--bar-h,3rem)] z-10 flex items-center justify-between gap-3 bg-surface px-4 py-3',
          expanded ? 'rounded-t-xl border-b border-line' : 'rounded-xl',
        )}
      >
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={f.path}
          onClick={() => toggleFile(f)}
          className={cx('flex min-w-0 flex-1 items-center gap-2 text-left', onViewed && f.reviewed && 'opacity-60')}
        >
          {expanded ? (
            <ChevronDown size={15} className="shrink-0 text-ink3" />
          ) : (
            <ChevronRight size={15} className="shrink-0 text-ink3" />
          )}
          <FileIcon status={f.status} />
          <span className="truncate text-[13px] font-medium">{f.path.split('/').pop()}</span>
          {isGenerated(f.path) && (
            <span
              className="shrink-0 rounded bg-sunken px-1.5 py-0.5 text-[11px] text-ink3"
              title="Lock file, snapshot, build output or generated code: folded at first"
            >
              Generated
            </span>
          )}
          {dir && <span className="hidden truncate text-[12px] text-ink3 sm:inline">{dir}</span>}
          {(f.hunks.length > 0 || f.truncated) && <LineStats file={f} />}
          {latest.latest && latest.at(f.path) && (
            <span
              className={cx(
                'shrink-0 text-[12px] whitespace-nowrap',
                latest.fresh(f.path) ? 'font-medium text-acc' : 'text-ink3',
              )}
              title={new Date(latest.at(f.path)!).toLocaleString()}
              data-tip-info
            >
              {sinceText(latest.now - latest.at(f.path)!)}
            </span>
          )}
          {f.changedSinceReview && (
            <span className="shrink-0 rounded bg-warn-soft px-1.5 py-0.5 text-[11px] text-warn">
              Changed since viewed
            </span>
          )}
        </button>
        <span className="flex shrink-0 items-center gap-2">
          <FileTools
            file={f}
            source={source}
            whole={!!whole[f.path]}
            onWhole={(v) => showWhole(f.path, v)}
            preview={!!preview[f.path]}
            onPreview={(v) => showPreview(f.path, v)}
          />
          {fileActions?.(f)}
          {onViewed && <ReviewCheck checked={f.reviewed} onToggle={() => toggleViewed(f)} />}
        </span>
      </header>
      <Deps file={f} />
      {expanded && (
        <div className="overflow-hidden rounded-b-xl">
          <DiffView
            file={f}
            split={split}
            annotations={notes}
            source={source}
            whole={!!whole[f.path]}
            preview={!!preview[f.path]}
          />
        </div>
      )}
    </section>
  )
}
