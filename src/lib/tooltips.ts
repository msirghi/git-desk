// Tooltips that show at once. Any element with a `title` gets one when the mouse is over it
// or it gets keyboard focus: the browser's own tooltip waits a second or more, which reads
// as "nothing happens". The title moves to `data-tip` so the two never show together; an
// icon-only button keeps its name for screen readers as `aria-label`.
import { useEffect } from 'react'

const DELAY = 120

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
      const r = el.getBoundingClientRect()
      const t = tip.getBoundingClientRect()
      const below = r.bottom + 6 + t.height < innerHeight
      const top = below ? r.bottom + 6 : r.top - 6 - t.height
      const left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), innerWidth - t.width - 8)
      tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    }

    const show = (el: HTMLElement) => {
      clearTimeout(timer)
      const text = textOf(el)
      if (!text) return hide()
      target = el
      timer = window.setTimeout(() => {
        if (target !== el || !el.isConnected) return
        tip.textContent = text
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
