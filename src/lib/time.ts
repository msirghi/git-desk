import { lang } from './i18n'

const formats = new Map<string, Intl.RelativeTimeFormat>()
const rtf = () => {
  const l = lang()
  if (!formats.has(l)) formats.set(l, new Intl.RelativeTimeFormat(l, { numeric: 'auto' }))
  return formats.get(l)!
}
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

export function ago(iso: string | null | undefined): string {
  const ru = lang() === 'ru'
  if (!iso) return ru ? 'никогда' : 'never'
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return ru ? 'только что' : 'just now'
  for (const [unit, size] of STEPS) {
    if (s >= size) return rtf().format(-Math.floor(s / size), unit)
  }
  return ru ? 'только что' : 'just now'
}

/** How long since then, short: "40 min", "5 h", "3 days". */
export function waited(iso: string): string {
  const ru = lang() === 'ru'
  const m = Math.max(0, (Date.now() - Date.parse(iso)) / 60_000)
  if (m < 60) return `${Math.floor(m)} ${ru ? 'мин' : 'min'}`
  if (m < 48 * 60) return `${Math.floor(m / 60)} ${ru ? 'ч' : 'h'}`
  const d = Math.floor(m / 1440)
  return ru ? `${d} дн.` : `${d} ${d === 1 ? 'day' : 'days'}`
}
