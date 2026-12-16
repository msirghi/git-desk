// Look, kept in this browser: light or dark (or as the system is), the size of code in
// diffs, and a zoom for the whole interface. Applied before the first render, so the page
// never flashes or jumps.
export const CODE_SIZES = [11, 12, 13, 14, 15, 16, 18]
export const UI_SCALES = [90, 100, 110, 125]

const CODE_KEY = 'git-desk:code-size'
const UI_KEY = 'git-desk:ui-scale'
const THEME_KEY = 'git-desk:theme'

export type Theme = 'system' | 'light' | 'dark'
export const THEMES: Theme[] = ['system', 'light', 'dark']
const dark = window.matchMedia('(prefers-color-scheme: dark)')

export function theme(): Theme {
  const t = localStorage.getItem(THEME_KEY) as Theme | null
  return t && THEMES.includes(t) ? t : 'system'
}

export function setTheme(t: Theme) {
  localStorage.setItem(THEME_KEY, t)
  applyAppearance()
  dark.addEventListener('change', applyAppearance)
}

export function codeSize(): number {
  const n = Number(localStorage.getItem(CODE_KEY))
  return CODE_SIZES.includes(n) ? n : 12
}

export function uiScale(): number {
  const n = Number(localStorage.getItem(UI_KEY))
  return UI_SCALES.includes(n) ? n : 100
}

export function applyAppearance() {
  const root = document.documentElement
  const t = theme()
  root.dataset.theme = t === 'system' ? (dark.matches ? 'dark' : 'light') : t
  root.style.setProperty('--code-size', `${codeSize()}px`)
  root.style.setProperty('zoom', uiScale() === 100 ? '' : `${uiScale()}%`)
}

export function setCodeSize(n: number) {
  localStorage.setItem(CODE_KEY, String(n))
  applyAppearance()
  window.dispatchEvent(new Event(TERM_SIZE_EVENT)) // the terminal follows, until it has a size of its own
  dark.addEventListener('change', applyAppearance)
}

// The terminal's own font size, in screen pixels: not tied to diffs or the interface zoom.
// Until it is set, it follows them, as it did before it had a setting of its own.
export const TERM_SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24]
const TERM_KEY = 'git-desk:terminal-font-size'
export const TERM_SIZE_EVENT = 'git-desk:terminal-font-size'

export function termSize(): number {
  const n = Number(localStorage.getItem(TERM_KEY))
  return TERM_SIZES.includes(n) ? n : Math.round((codeSize() * uiScale()) / 100)
}

export function setTermSize(n: number) {
  localStorage.setItem(TERM_KEY, String(n))
  window.dispatchEvent(new Event(TERM_SIZE_EVENT))
}

/** One step bigger (1) or smaller (-1), or back to following the code size (0). */
export function stepTermSize(dir: -1 | 0 | 1) {
  if (dir === 0) {
    localStorage.removeItem(TERM_KEY)
    window.dispatchEvent(new Event(TERM_SIZE_EVENT))
    return
  }
  const now = termSize()
  const next = dir > 0 ? TERM_SIZES.find((n) => n > now) : [...TERM_SIZES].reverse().find((n) => n < now)
  if (next) setTermSize(next)
}

export function setUiScale(n: number) {
  localStorage.setItem(UI_KEY, String(n))
  applyAppearance()
  window.dispatchEvent(new Event(TERM_SIZE_EVENT)) // the terminal follows, until it has a size of its own
  dark.addEventListener('change', applyAppearance)
}

applyAppearance()
dark.addEventListener('change', applyAppearance)
