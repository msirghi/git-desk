// Per-file buttons in a review: the whole file, open in the editor, blame and history.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, History, UnfoldVertical } from 'lucide-react'
import type { FileChange, FileSource } from '../../../shared/types.ts'
import { editorName, localRepo, openFile } from '../../lib/editor'
import { gapsOf } from '../../lib/gaps'
import { errorText, notify } from '../../lib/notify'
import { cx } from '../../lib/format'
import { FileInfo } from './FileInfo'

const firstChanged = (f: FileChange) =>
  f.hunks.flatMap((h) => h.lines).find((l) => l.type !== 'ctx' && l.newNo)?.newNo ?? 1

export function FileTools({
  file,
  source,
  whole,
  onWhole,
}: {
  file: FileChange
  source?: FileSource
  whole: boolean
  onWhole: (v: boolean) => void
}) {
  const [info, setInfo] = useState(false)
  const repoId = localRepo(source)
  const canWhole = !!source && !!gapsOf(file)
  const exists = file.status !== 'deleted' && !file.directory
  const btn = 'flex h-7 w-7 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink'
  return (
    <>
      {canWhole && (
        <button
          className={cx(btn, whole && 'bg-acc-soft text-acc hover:bg-acc-soft hover:text-acc')}
          title={whole ? 'Show only the changes' : 'Show the whole file'}
          onClick={() => onWhole(!whole)}
        >
          <UnfoldVertical size={15} />
        </button>
      )}
      {repoId && exists && (
        <button className={btn} title="Blame and history" onClick={() => setInfo(true)}>
          <History size={15} />
        </button>
      )}
      {repoId && exists && (
        <button
          className={btn}
          title={`Open in ${editorName()}`}
          onClick={() => openFile(repoId, file.path, firstChanged(file)).catch((e) => notify(errorText(e), 'error'))}
        >
          <ExternalLink size={15} />
        </button>
      )}
      {/* to the page body: the file header is sticky, and would trap the panel under the review bar */}
      {info &&
        repoId &&
        createPortal(
          <FileInfo
            repoId={repoId}
            path={file.path}
            rev={source?.kind === 'local' ? source.rev : undefined}
            onClose={() => setInfo(false)}
          />,
          document.body,
        )}
    </>
  )
}
