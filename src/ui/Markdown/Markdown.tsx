// Markdown written on GitHub (a pull request's description, a comment), rendered and
// sanitized. Shows the plain text until the HTML is ready, so nothing jumps to empty.
import { useEffect, useState } from 'react'
import { renderMarkdown } from '../../lib/markdown'
import { cx } from '../../lib/format'

export function Markdown({ text, className }: { text: string; className?: string }) {
  const [html, setHtml] = useState<{ for: string; html: string } | null>(null)
  useEffect(() => {
    let stale = false
    void renderMarkdown(text).then((h) => !stale && setHtml({ for: text, html: h }))
    return () => {
      stale = true
    }
  }, [text])
  if (html?.for !== text) return <div className={cx('whitespace-pre-wrap', className)}>{text}</div>
  return <div className={cx('md-preview md-compact', className)} dangerouslySetInnerHTML={{ __html: html.html }} />
}
