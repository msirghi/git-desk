const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

export function ago(iso: string | null | undefined): string {
  if (!iso) return 'never'
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  for (const [unit, size] of STEPS) {
    if (s >= size) return rtf.format(-Math.floor(s / size), unit)
  }
  return 'just now'
}

/** How long since then, short: "40 min", "5 h", "3 days". */
export function waited(iso: string): string {
  const m = Math.max(0, (Date.now() - Date.parse(iso)) / 60_000)
  if (m < 60) return `${Math.floor(m)} min`
  if (m < 48 * 60) return `${Math.floor(m / 60)} h`
  const d = Math.floor(m / 1440)
  return `${d} ${d === 1 ? 'day' : 'days'}`
}
