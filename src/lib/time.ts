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
