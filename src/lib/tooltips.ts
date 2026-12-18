// Tooltips that show quickly, but only where they add something: on an icon with no words,
// on text cut short (the whole of it), and where the element is marked `data-tip-info`
// (an exact date, a ticket's summary, details of a pull request). A button that already says
// what it does shows nothing. The title moves to `data-tip` so the browser's own tooltip
// never shows; an icon-only button keeps its name for screen readers as `aria-label`.
import { useEffect } from 'react'
import { keys } from './keyLabel'

const DELAY = 200

/** Words you can see on the element; hidden labels (sm:inline on a narrow window) don't count. */
const visibleText = (el: HTMLElement) => el.innerText.trim()

/** Some text in it is cut off with an ellipsis or by its box. */
function cut(el: HTMLElement): boolean {
  if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') return true
  for (const c of el.querySelectorAll<HTMLElement>('*')) {
    if (c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).textOverflow === 'ellipsis') return true
  }
  return false
}

const worthShowing = (el: HTMLElement) => el.hasAttribute('data-tip-info') || !visibleText(el) || cut(el)

export function useTooltips() {
  useEffect(() => {
    const tip = document.createElement('div')
    tip.setAttribute('role', 'tooltip')
    tip.className = 'tooltip'
    tip.hidden = true
    document.body.append(tip)
    let target: HTMLElement | null = null
    let timer = 0

    const textOf = (el: HTMLElement) => {
      const title = el.getAttribute('title')
      if (title) {
        el.dataset.tip = title
        el.removeAttribute('title')
        if (!el.hasAttribute('aria-label') && !el.textContent?.trim()) el.setAttribute('aria-label', title)
      }
      return el.dataset.tip ?? ''
    }

    const place = (el: HTMLElement) => {
      // the interface zoom (Settings → Appearance) sits on <html>: rects are in screen pixels,
      // the translate is in the page's own, which are this much bigger
      const zoom = tip.offsetWidth ? tip.getBoundingClientRect().width / tip.offsetWidth : 1
      // the window, in screen pixels like the rects
      const width = innerWidth
      const height = innerHeight
      tip.style.maxWidth = `min(18rem, ${Math.floor((width - 16) / zoom)}px)`
      const r = el.getBoundingClientRect()
      const t = tip.getBoundingClientRect()
      const below = r.bottom + 6 + t.height < height
      const top = Math.max(8, below ? r.bottom + 6 : r.top - 6 - t.height)
      const left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), width - t.width - 8)
      tip.style.transform = `translate(${Math.round(left / zoom)}px, ${Math.round(top / zoom)}px)`
    }

    const show = (el: HTMLElement) => {
      clearTimeout(timer)
      const text = textOf(el)
      if (!text || !worthShowing(el)) return hide()
      target = el
      timer = window.setTimeout(() => {
        if (target !== el || !el.isConnected) return
        tip.textContent = keys(text)
        tip.hidden = false
        place(el)
      }, DELAY)
    }

    const hide = () => {
      clearTimeout(timer)
      target = null
      tip.hidden = true
    }

    const tipped = (n: EventTarget | null) =>
      n instanceof Element ? (n.closest('[title], [data-tip]') as HTMLElement | null) : null

    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const el = tipped(e.target)
      if (el === target) return
      if (el) show(el)
      else hide()
    }
    const focus = (e: FocusEvent) => {
      const el = tipped(e.target)
      if (el && el === e.target && el.matches(':focus-visible')) show(el)
    }
    const out = (e: PointerEvent) => {
      if (target && !target.contains(e.relatedTarget as Node | null)) hide()
    }

    document.addEventListener('pointerover', over)
    document.addEventListener('pointerout', out)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', hide)
    document.addEventListener('keydown', hide)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('blur', hide)
    return () => {
      hide()
      tip.remove()
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerout', out)
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', hide)
      document.removeEventListener('keydown', hide)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('blur', hide)
    }
  }, [])
}
