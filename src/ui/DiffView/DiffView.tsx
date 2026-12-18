import { Undo2 } from 'lucide-react'
import type { FileChange, FileSource } from '../../../shared/types/index.ts'
import { isImage, isMarkdown } from '../../lib/raw'
import { Confirm } from '../Confirm'
import { GapView } from './GapView'
import { Hunk } from './Hunk'
import { ImageDiff } from './ImageDiff'
import { MarkdownPreview } from './MarkdownPreview'
import type { Annotations } from './types'
import { useGaps } from './useGaps'

export function DiffView({
  file,
  split = false,
  annotations,
  source,
  whole = false,
  preview = false,
}: {
  file: FileChange
  split?: boolean
  annotations?: Annotations
  /** Where to load the whole file from, to show the lines around a change. */
  source?: FileSource
  /** Show every line of the file, not only the changes. */
  whole?: boolean
  /** Markdown: show it rendered. */
  preview?: boolean
}) {
  const ctx = useGaps(file, source, whole)
  if (source && isImage(file.path)) return <ImageDiff file={file} source={source} />
  if (preview && source && isMarkdown(file.path)) return <MarkdownPreview source={source} path={file.path} />
  if (file.directory)
    return <div className="px-4 py-3 text-[13px] text-ink2">Untracked folder (or a nested repository) — no diff.</div>
  if (file.binary) return <div className="px-4 py-3 text-[13px] text-ink2">Binary file — no text diff.</div>
  if (!file.hunks.length)
    return (
      <div className="px-4 py-3 text-[13px] text-ink2">
        {file.whitespaceOnly
          ? 'Only whitespace changes (hidden).'
          : file.truncated
            ? 'Too large to show here.'
            : 'No content changes (mode or rename only).'}
      </div>
    )
  return (
    <div className="quiet-scroll overflow-x-auto font-mono text-[length:var(--code-size,12px)] leading-[calc(var(--code-size,12px)*1.66)]">
      {file.oldPath && <div className="px-3 py-1 text-ink3">Renamed from {file.oldPath}</div>}
      {/* As wide as the longest line, so row colours run to the end when scrolled sideways. */}
      <div className={split ? '' : 'w-max min-w-full'}>
        {file.hunks.map((hunk, i) => (
          <div key={i}>
            {annotations?.onDiscardHunk && file.hunks.length > 1 && (
              <div className="sticky left-0 flex w-fit items-center px-1 font-sans">
                <Confirm
                  question="Discard this part?"
                  confirm="Discard"
                  label={`Discard this part (${hunk.header.split('@@')[1]?.trim() ?? ''})`}
                  onConfirm={() => annotations.onDiscardHunk!(file.path, hunk.header)}
                >
                  <Undo2 size={12} /> <span className="text-[11px]">Discard this part</span>
                </Confirm>
              </div>
            )}
            <GapView ctx={ctx} i={i} header={hunk.header} path={file.path} split={split} annotations={annotations} />
            <Hunk path={file.path} lines={hunk.lines} split={split} annotations={annotations} />
          </div>
        ))}
        <GapView ctx={ctx} i={file.hunks.length} path={file.path} split={split} annotations={annotations} />
      </div>
      {file.truncated && (
        <div className="bg-warn-soft px-3 py-2 font-sans text-[12px] text-warn">
          Large diff — only the first part is shown.
        </div>
      )}
    </div>
  )
}
