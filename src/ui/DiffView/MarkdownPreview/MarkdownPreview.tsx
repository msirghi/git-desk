// A Markdown file as it reads, after the change.
import { renderMarkdown } from '../../../lib/markdown'
import type { FileSource } from '../../../../shared/types/index.ts'
import { api, useApi } from '../../../lib/api'

export function MarkdownPreview({ source, path }: { source: FileSource; path: string }) {
  // source is rebuilt every render; its parts are what matter
  const { data: html, error } = useApi(
    () => api.fileText(source, path).then(renderMarkdown),
    [JSON.stringify(source), path],
  )
  if (error) return <p className="px-4 py-3 text-[13px] text-del">{error}</p>
  if (html === null) return <p className="px-4 py-3 text-[13px] text-ink2">Rendering…</p>
  return <div className="md-preview px-6 py-5" dangerouslySetInnerHTML={{ __html: html }} />
}
