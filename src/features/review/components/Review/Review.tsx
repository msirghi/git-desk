import { Pilcrow, FolderTree, RefreshCw } from 'lucide-react'

import { FindContext } from '../../../../lib/find'
import { cx } from '../../../../lib/format'

import { FileFilter, FileTree } from '../../../../components/FileTree'
import { Flags } from '../../../../components/review/Flags'

import { ReviewFile } from './ReviewFile'
import { ReviewToolbar } from './ReviewToolbar'
import { Totals } from './Totals'
import type { ReviewProps } from './types'
import { useReview } from './useReview'

export function Review(props: ReviewProps) {
  const { files, aside } = props
  const review = useReview(props)
  const {
    tree,
    find,
    filter,
    setFilter,
    shown,
    jumpTo,
    ws,
    setWhitespace,
    changedAgain,
    treeOpen,
    setTreeOpen,
    added,
    removed,
  } = review
  const totals = <Totals files={files.length} added={added} removed={removed} />

  return (
    <FindContext.Provider value={find.q}>
      <div
        data-review-root
        className="lg:grid lg:gap-0"
        style={{ gridTemplateColumns: tree.hidden ? 'minmax(0,1fr)' : `${tree.width}px minmax(0,1fr)` }}
      >
        {!tree.hidden && (
          <aside className="relative hidden lg:block">
            <div className="thin-scroll sticky top-4 max-h-[calc(100vh-2rem-var(--dock-h,0px))] overflow-y-auto pr-4">
              {aside}
              {totals}
              <FileFilter value={filter} onChange={setFilter} />
              <div className="mt-2">
                <FileTree files={shown} onSelect={jumpTo} />
              </div>
            </div>
            {/* drag to resize */}
            <div
              {...tree.handle}
              title="Drag to resize"
              className="group absolute top-0 right-0 bottom-0 w-3 cursor-col-resize touch-none"
            >
              <div className="mx-auto h-full w-px bg-line group-hover:w-0.5 group-hover:bg-acc" />
            </div>
          </aside>
        )}

        <div className={cx('min-w-0', !tree.hidden && 'lg:pl-5')}>
          {/* Stays at the top while you scroll; each file's header sticks just below it. */}
          <ReviewToolbar review={review} options={props} totals={totals} />

          {ws && (
            <p className="mt-3 flex items-center gap-1.5 text-[13px] text-ink2">
              <Pilcrow size={13} /> Whitespace changes are hidden ·{' '}
              <button onClick={() => setWhitespace(false)} className="text-acc hover:underline">
                show them
              </button>
            </p>
          )}

          {changedAgain > 0 && (
            <p className="mt-3 flex items-center gap-1.5 text-[13px] text-warn">
              <RefreshCw size={13} /> {changedAgain} {changedAgain === 1 ? 'file has' : 'files have'} changed since you
              viewed {changedAgain === 1 ? 'it' : 'them'}
            </p>
          )}

          {/* Narrow windows: totals, filter and an on-demand tree above the diffs. */}
          <div className="mt-4 lg:hidden">
            {aside}
            {totals}
          </div>
          <div className="mt-2 flex items-center gap-2 lg:hidden">
            <div className="min-w-0 flex-1">
              <FileFilter value={filter} onChange={setFilter} />
            </div>
            <button
              onClick={() => setTreeOpen(!treeOpen)}
              className={cx(
                'flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[13px]',
                treeOpen ? 'border-acc text-acc' : 'border-line2 text-ink2',
              )}
            >
              <FolderTree size={14} /> Files
            </button>
          </div>
          {treeOpen && (
            <div className="mt-2 rounded-lg border border-line bg-surface p-1 lg:hidden">
              <FileTree files={shown} onSelect={jumpTo} />
            </div>
          )}
          {filter && (
            <p className="mt-3 text-[12px] text-ink3">
              Showing {shown.length} of {files.length} files
            </p>
          )}

          <Flags files={files} onJump={jumpTo} />

          <div className="mt-5 space-y-3">
            {shown.map((f) => (
              <ReviewFile key={f.path} file={f} review={review} options={props} />
            ))}
          </div>
        </div>
      </div>
    </FindContext.Provider>
  )
}
