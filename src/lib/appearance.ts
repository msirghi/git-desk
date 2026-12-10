// Text sizes, kept in this browser: the size of code in diffs, and a zoom for the whole
// interface. Applied before the first render, so the page never jumps.
export const CODE_SIZES = [11, 12, 13, 14, 15, 16, 18]
export const UI_SCALES = [90, 100, 110, 125]

const CODE_KEY = 'git-desk:code-size'
const UI_KEY = 'git-desk:ui-scale'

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
  root.style.setProperty('--code-size', `${codeSize()}px`)
  root.style.setProperty('zoom', uiScale() === 100 ? '' : `${uiScale()}%`)
}

export function setCodeSize(n: number) {
  localStorage.setItem(CODE_KEY, String(n))
  applyAppearance()
}

export function setUiScale(n: number) {
  localStorage.setItem(UI_KEY, String(n))
  applyAppearance()
}

applyAppearance()
