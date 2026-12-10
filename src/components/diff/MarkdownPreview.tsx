// A Markdown file as it reads, after the change. The HTML is sanitized: a pull request's
// README must not be able to run script in this page.
import { useEffect, useState } from 'react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'

// Links open outside the app; links relative to the repository go nowhere useful here.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName !== 'A') return
  const href = node.getAttribute('href') ?? ''
  if (/^https?:\/\//i.test(href)) {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noreferrer')
  } else node.removeAttribute('href')
})
import type { FileSource } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { errorText } from '../../lib/notify'

export function MarkdownPreview({ source, path }: { source: FileSource; path: string }) {
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    api.fileText(source, path).then(
      async (text) => {
        const raw = await marked.parse(text, { gfm: true })
        if (live) setHtml(DOMPurify.sanitize(raw, { FORBID_TAGS: ['style', 'form', 'input'] }))
      },
      (e) => live && setError(errorText(e)),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- source is rebuilt every render; its parts are what matter
  }, [JSON.stringify(source), path])
  if (error) return <p className="px-4 py-3 text-[13px] text-del">{error}</p>
  if (html === null) return <p className="px-4 py-3 text-[13px] text-ink2">Rendering…</p>
  return <div className="md-preview px-6 py-5" dangerouslySetInnerHTML={{ __html: html }} />
}
