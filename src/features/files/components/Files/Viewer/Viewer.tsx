import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Copy, ExternalLink, Loader2 } from 'lucide-react'
import type { RepoSummary } from '../../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../../lib/api'
import { cx } from '../../../../../lib/format'
import { highlightFile } from '../../../../../lib/highlight'
import { editor, editorName } from '../../../../../lib/editor'
import { notify } from '../../../../../lib/notify'
import { isImage } from '../../../../../lib/raw'
import type { Open } from '../types'

export function Viewer({ repo, file, path }: { repo: RepoSummary; file: Open; path: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const image = isImage(file.path)
  const { data: text, error } = useApi(
    image ? null : () => api.fileText({ kind: 'local', repoId: repo.id }, file.path),
    [repo.id, file.path, image],
  )

  const binary = text !== null && text.slice(0, 8000).includes('\0')
  const lines = useMemo(() => (text === null || binary ? [] : text.replace(/\n$/, '').split('\n')), [text, binary])
  const html = useMemo(
    () => (text === null || binary ? null : highlightFile(file.path, text.replace(/\n$/, ''))),
    [text, binary, file.path],
  )

  useEffect(() => {
    if (!file.line || !lines.length) return
    box.current?.querySelector(`[data-line="${file.line}"]`)?.scrollIntoView({ block: 'center' })
  }, [file.line, lines.length])

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
        {path}
        {lines.length > 0 && (
          <span className="shrink-0 text-[11px] text-ink3">{lines.length.toLocaleString()} lines</span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <button
            onClick={() => void navigator.clipboard.writeText(file.path).then(() => notify('Copied the path'))}
            title="Copy the path"
            aria-label="Copy the path"
            className="grid h-7 w-7 place-items-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
          >
            <Copy size={14} />
          </button>
          <button
            onClick={() =>
              void api
                .open(repo.id, file.path, file.line ?? 1, editor())
                .catch((e: Error) => notify(e.message, 'error'))
            }
            title={`Open in ${editorName()}`}
            aria-label={`Open in ${editorName()}`}
            className="grid h-7 w-7 place-items-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
          >
            <ExternalLink size={14} />
          </button>
        </div>
      </div>
      <div ref={box} className="thin-scroll min-h-0 flex-1 overflow-auto">
        {image ? (
          <div className="grid min-h-full place-items-center p-6">
            <img
              src={`/api/repos/${repo.id}/raw?${new URLSearchParams({ path: file.path })}`}
              alt={file.path}
              className="max-h-full max-w-full"
            />
          </div>
        ) : error ? (
          <p className="p-4 text-[13px] text-del">{error}</p>
        ) : text === null ? (
          <p className="flex items-center gap-2 p-4 text-[13px] text-ink3">
            <Loader2 size={13} className="animate-spin" /> Reading…
          </p>
        ) : binary ? (
          <p className="p-4 text-[13px] text-ink3">A binary file: nothing to show as text.</p>
        ) : (
          <table className="w-full border-collapse font-mono text-[12.5px] leading-[1.55]">
            <tbody>
              {lines.map((l, i) => (
                <tr key={i} data-line={i + 1} className={cx(file.line === i + 1 && 'bg-warn-soft')}>
                  <td className="w-px pr-3 pl-3 text-right align-top text-ink3 select-none tabular-nums">{i + 1}</td>
                  {html ? (
                    <td className="pr-4 whitespace-pre" dangerouslySetInnerHTML={{ __html: html[i] ?? '' }} />
                  ) : (
                    <td className="pr-4 whitespace-pre">{l}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
