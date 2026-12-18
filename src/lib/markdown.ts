// Markdown to safe HTML. The HTML is sanitized: a README must not be able to run script in
// this page. Web links open outside the app. Read from a repository (the Markdown viewer),
// links to other files there become data-md="path" (the viewer opens them) and pictures
// load from the repository. A picture from the web is not loaded by itself: that would
// tell its host who opened the file and when. It shows as a button that loads it.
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
    return holdExternalImages(
      DOMPurify.sanitize(raw, {
        FORBID_TAGS: ['style', 'form', 'input', 'video', 'audio', 'source', 'track', 'picture'],
        // inline styles could still load from the web (background: url(…))
        FORBID_ATTR: ['style', 'srcset'],
      }),
    )
  } finally {
    here = null
  }
}

const EXTERNAL = /^(https?:)?\/\//i

/** Pictures from the web become "Show image" buttons (the click handler below loads them). */
export function holdExternalImages(html: string): string {
  const t = document.createElement('template')
  t.innerHTML = html
  const images = [...t.content.querySelectorAll('img')].filter((img) => EXTERNAL.test(img.getAttribute('src') ?? ''))
  if (!images.length) return html
  for (const img of images) {
    const src = img.getAttribute('src') ?? ''
    let host = ''
    try {
      host = new URL(src, location.href).host
    } catch {
      img.remove()
      continue
    }
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'md-ext-img'
    b.dataset.src = src
    if (img.alt) b.dataset.alt = img.alt
    b.textContent = `Show image${img.alt ? ` “${img.alt}”` : ''} from ${host}`
    img.replaceWith(b)
  }
  return t.innerHTML
}

/** Loads a held picture when its button is clicked, without telling the host where it was shown. */
export function showExternalImage(button: HTMLElement) {
  const img = document.createElement('img')
  img.referrerPolicy = 'no-referrer'
  img.src = button.dataset.src ?? ''
  img.alt = button.dataset.alt ?? ''
  button.replaceWith(img)
}

// Capture: before any link around the picture (a badge usually is one) opens.
if (typeof document !== 'undefined')
  document.addEventListener(
    'click',
    (e) => {
      const b = (e.target as Element | null)?.closest?.('button.md-ext-img')
      if (!(b instanceof HTMLElement)) return
      e.preventDefault()
      e.stopPropagation()
      showExternalImage(b)
    },
    true,
  )
