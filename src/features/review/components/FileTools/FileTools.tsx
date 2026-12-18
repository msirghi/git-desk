// Per-file buttons in a review: the whole file, open in the editor, blame and history.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, ExternalLink, Eye, History, MessageCircleQuestion, Pencil, UnfoldVertical } from 'lucide-react'
import { askAbout } from '../../../../lib/ask'
import { EditFile } from './EditFile'
import { isMarkdown } from '../../../../lib/raw'
import type { FileChange, FileSource } from '../../../../../shared/types/index.ts'
import { editorName, localRepo, openFile } from '../../../../lib/editor'
import { gapsOf } from '../../../../lib/gaps'
import { errorText, notify } from '../../../../lib/notify'
import { cx } from '../../../../lib/format'
import { api } from '../../../../lib/api'
import { FileInfo } from './FileInfo'
import { ImpactButton } from '../../../impact'

/** The file as it is (after the change), text only, onto the clipboard. */
async function copyRaw(source: FileSource, path: string): Promise<void> {
  const text = api.fileText(source, path)
  // Safari wants the clipboard write started in the click itself, so hand it the promise
  if (typeof ClipboardItem !== 'undefined' && ClipboardItem.supports?.('text/plain') !== false) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) }),
      ])
      return
    } catch (e) {
      // a failed fetch is the error to show; otherwise try the plain way below
      await text
      if (!(e instanceof DOMException)) throw e
    }
  }
  await navigator.clipboard.writeText(await text)
}

const firstChanged = (f: FileChange) =>
  f.hunks.flatMap((h) => h.lines).find((l) => l.type !== 'ctx' && l.newNo)?.newNo ?? 1

export function FileTools({
  file,
  source,
  whole,
  onWhole,
  preview,
  onPreview,
}: {
  file: FileChange
  source?: FileSource
  whole: boolean
  onWhole: (v: boolean) => void
  preview: boolean
  onPreview: (v: boolean) => void
}) {
  const [info, setInfo] = useState(false)
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)
  // only the working copy can be edited (not a commit, a stash or a pull request)
  const editable =
    source?.kind === 'local' && !source.rev && file.status !== 'deleted' && !file.directory && !file.binary
  const repoId = localRepo(source)
  const canWhole = !!source && !!gapsOf(file)
  const exists = file.status !== 'deleted' && !file.directory
  const btn = 'flex h-7 w-7 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink'
  return (
    <>
      {source && exists && isMarkdown(file.path) && (
        <button
          className={cx(btn, preview && 'bg-acc-soft text-acc hover:bg-acc-soft hover:text-acc')}
          title={preview ? 'Show the diff' : 'Show it rendered'}
          onClick={() => onPreview(!preview)}
        >
          <Eye size={15} />
        </button>
      )}
      {canWhole && !preview && (
        <button
          className={cx(btn, whole && 'bg-acc-soft text-acc hover:bg-acc-soft hover:text-acc')}
          title={whole ? 'Show only the changes' : 'Show the whole file'}
          onClick={() => onWhole(!whole)}
        >
          <UnfoldVertical size={15} />
        </button>
      )}
      {!file.binary && !file.directory && file.hunks.length > 0 && (
        <button
          className={btn}
          title="Ask the agent: copies this change (or the lines you selected in it) with a question to finish"
          onClick={(e) => void askAbout(file, e.currentTarget)}
        >
          <MessageCircleQuestion size={15} />
        </button>
      )}
      {source && exists && !file.binary && (
        <button
          className={cx(btn, copied && 'text-add hover:text-add')}
          title="Copy the whole file, as it is after this change"
          onClick={() =>
            copyRaw(source, file.path).then(
              () => {
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              },
              (e) => notify(errorText(e), 'error'),
            )
          }
        >
          {copied ? <Check size={15} /> : <Copy size={14} />}
        </button>
      )}
      {editable && repoId && (
        <button className={btn} title="Edit the file here" onClick={() => setEditing(true)}>
          <Pencil size={14} />
        </button>
      )}
      {editing && repoId && (
        <EditFile repoId={repoId} path={file.path} line={firstChanged(file)} onClose={() => setEditing(false)} />
      )}
      {repoId &&
        exists &&
        source?.kind === 'local' &&
        !source.rev &&
        /\.(m|c)?[jt]sx?$|\.(vue|svelte)$/.test(file.path) && <ImpactButton repoId={repoId} path={file.path} />}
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
