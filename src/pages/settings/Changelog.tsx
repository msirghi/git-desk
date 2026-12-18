// What's new: the last releases on GitHub, newest first, with the one you run marked.
// The newest opens by itself; the rest open with a click.
import { useEffect, useState } from 'react'
import { ChevronRight, ExternalLink } from 'lucide-react'
import type { ReleaseNote } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { cx } from '../../lib/format'
import { Markdown } from '../../components/markdown/Markdown'

const newer = (a: string, b: string) => {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0)
  return false
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** `refresh` changes when Settings checks for updates: the list is asked for again then. */
export function Changelog({ current, refresh }: { current: string | undefined; refresh: number }) {
  const [notes, setNotes] = useState<ReleaseNote[] | null | 'failed'>(null)
  const [open, setOpen] = useState<Set<string> | null>(null)

  useEffect(() => {
    let stale = false
    api.releases(refresh > 0).then(
      (n) => !stale && setNotes(n),
      () => !stale && setNotes((was) => (Array.isArray(was) ? was : 'failed')),
    )
    return () => {
      stale = true
    }
  }, [refresh])

  const shown = open ?? new Set(Array.isArray(notes) && notes[0] ? [notes[0].version] : [])
  const toggle = (v: string) => {
    const next = new Set(shown)
    if (next.has(v)) next.delete(v)
    else next.add(v)
    setOpen(next)
  }

  return (
    <section className="mt-10">
      <h2 className="text-[15px] font-semibold">What’s new</h2>
      {notes === null && <p className="mt-2 text-[13px] text-ink3">Loading the latest releases…</p>}
      {notes === 'failed' && (
        <p className="mt-2 text-[13px] text-ink3">Could not reach GitHub to read the releases. Try again later.</p>
      )}
      {Array.isArray(notes) && (
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {notes.map((n) => {
            const isOpen = shown.has(n.version)
            const installed = n.version === current
            const ahead = !!current && newer(n.version, current)
            return (
              <li key={n.version}>
                <div className="flex items-center gap-2 px-3 py-2">
                  <button
                    onClick={() => toggle(n.version)}
                    aria-expanded={isOpen}
                    className="-ml-1 flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-sunken"
                  >
                    <ChevronRight
                      size={14}
                      className={cx('shrink-0 text-ink3 transition-transform', isOpen && 'rotate-90')}
                    />
                    <span className="font-mono text-[13px] font-medium">v{n.version}</span>
                    {installed && (
                      <span className="rounded bg-acc-soft px-1.5 py-px text-[11px] font-medium text-acc">
                        Installed
                      </span>
                    )}
                    {ahead && (
                      <span className="rounded bg-add-soft px-1.5 py-px text-[11px] font-medium text-add">New</span>
                    )}
                    <span className="ml-auto shrink-0 text-[12px] text-ink3">{day(n.date)}</span>
                  </button>
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`v${n.version} on GitHub`}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded text-ink3 hover:bg-sunken hover:text-ink"
                  >
                    <ExternalLink size={13} />
                  </a>
                </div>
                {isOpen && (
                  <div className="px-3 pb-3 pl-9 text-[13px]">
                    {n.body ? <Markdown text={n.body} /> : <p className="text-ink3">No notes for this release.</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
