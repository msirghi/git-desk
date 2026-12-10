// Markdown to safe HTML. The HTML is sanitized: a README must not be able to run script in
// this page. Web links open outside the app. Read from a repository (the Markdown viewer),
// links to other files there become data-md="path" (the viewer opens them) and pictures
// load from the repository.
import DOMPurify from 'dompurify'
import { marked } from 'marked'

let here: { repoId: string; path: string } | null = null

/** "docs/a.md" + "../b.md#x" → "b.md" (null when it leaves the repository). */
export function resolvePath(from: string, href: string): string | null {
  const clean = decodeURIComponent(href.split(/[?#]/)[0])
  if (!clean) return null
  const parts = clean.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const p of clean.replace(/^\//, '').split('/')) {
    if (p === '..') {
      if (!parts.length) return null
      parts.pop()
    } else if (p && p !== '.') parts.push(p)
  }
  return parts.join('/') || null
}

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'IMG' && here) {
    const src = node.getAttribute('src') ?? ''
    const path = !/^(https?:|data:)/i.test(src) && resolvePath(here.path, src)
    if (path) node.setAttribute('src', `/api/repos/${here.repoId}/raw?path=${encodeURIComponent(path)}`)
    return
  }
  if (node.tagName !== 'A') return
  const href = node.getAttribute('href') ?? ''
  if (/^https?:\/\//i.test(href)) {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noreferrer')
    return
  }
  node.removeAttribute('href')
  const path = here && !href.startsWith('#') && resolvePath(here.path, href)
  if (path) {
    node.setAttribute('data-md', path)
    node.setAttribute('href', '#')
  }
})

export async function renderMarkdown(text: string, from?: { repoId: string; path: string }): Promise<string> {
  // task lists: inputs are not allowed through, so show the boxes as marks
  const raw = (await marked.parse(text, { gfm: true })).replace(
    /<input (checked="" )?disabled="" type="checkbox">/g,
    (_, on: string | undefined) => `<span class="md-check">${on ? '☑' : '☐'}</span>`,
  )
  here = from ?? null
  try {
    return DOMPurify.sanitize(raw, { FORBID_TAGS: ['style', 'form', 'input'] })
  } finally {
    here = null
  }
}
