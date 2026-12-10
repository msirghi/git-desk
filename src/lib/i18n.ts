// The interface in Russian (Settings → Language). The pages are written in English; this
// swaps their text on screen, and keeps swapping as React updates it. Code, diffs, file
// names, commit messages and anything typed are left alone.
import { RU, RU_ATTRS, RU_PATTERNS, RU_TOASTS } from './ru'

export type Lang = 'en' | 'ru'
const KEY = 'git-desk:lang'

export const lang = (): Lang => (localStorage.getItem(KEY) === 'ru' ? 'ru' : 'en')

const SKIP = 'pre, code, table, textarea, input, kbd, .font-mono, .md-preview, [data-no-translate]'
const ATTRS = ['placeholder', 'title', 'aria-label']

function pattern(list: typeof RU_PATTERNS, text: string): string | null {
  for (const [re, fn] of list) {
    const m = re.exec(text)
    if (m) return fn(...m.slice(1))
  }
  return null
}

function translate(text: string, where: Element | null, attr: boolean): string | null {
  const t = text.trim()
  if (!t || !/[A-Za-z]/.test(t)) return null
  const hit =
    RU[t] ??
    pattern(RU_PATTERNS, t) ??
    (where?.closest('[role="status"]') ? pattern(RU_TOASTS, t) : null) ??
    (attr ? pattern(RU_ATTRS, t) : null)
  if (!hit) return null
  return text.replace(t, hit)
}

function textNode(n: Text) {
  const el = n.parentElement
  if (!el || el.closest(SKIP)) return
  const next = translate(n.data, el, false)
  if (next !== null && next !== n.data) n.data = next
}

function attrs(el: Element) {
  if (el.closest('pre, code, table, .md-preview, [data-no-translate]')) return
  for (const a of ATTRS) {
    const v = el.getAttribute(a)
    if (!v) continue
    const next = translate(v, el, true)
    if (next !== null && next !== v) el.setAttribute(a, next)
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return textNode(root as Text)
  if (!(root instanceof Element)) return
  attrs(root)
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) textNode(n as Text)
    else attrs(n as Element)
  }
}

let observer: MutationObserver | null = null

export function applyLanguage(l: Lang) {
  localStorage.setItem(KEY, l)
  document.documentElement.lang = l
  observer?.disconnect()
  observer = null
  if (l !== 'ru') return
  walk(document.body)
  observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') textNode(r.target as Text)
      else if (r.type === 'attributes') attrs(r.target as Element)
      else r.addedNodes.forEach(walk)
    }
  })
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  })
}
