import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { GrepHit, RepoSummary } from '../../../../../../shared/types/index.ts'
import { api } from '../../../../../lib/api'
import { cx } from '../../../../../lib/format'
import type { Open } from '../types'
import { Mark } from './Mark'
import { Field } from '../Field'

export function SearchPane({
  repo,
  input,
  onOpen,
}: {
  repo: RepoSummary
  input: React.RefObject<HTMLInputElement | null>
  onOpen: (o: Open) => void
}) {
  const [q, setQ] = useState('')
  const [path, setPath] = useState('')
  const [caseSensitive, setCase] = useState(false)
  const [word, setWord] = useState(false)
  const [regex, setRegex] = useState(false)
  const [found, setFound] = useState<{ key: string; hits: GrepHit[]; cut: boolean } | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const active = q.trim().length >= 2
  const key = JSON.stringify([q, path, caseSensitive, word, regex])
  const res = active ? found : null
  const busy = active && found?.key !== key

  useEffect(() => {
    if (!active) return
    let stale = false
    const t = setTimeout(() => {
      api.grep(repo.id, { q, path, caseSensitive, word, regex }).then(
        (r) => !stale && setFound({ key, ...r }),
        () => !stale && setFound({ key, hits: [], cut: false }),
      )
    }, 250)
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [repo.id, active, key, q, path, caseSensitive, word, regex])

  const groups = useMemo(() => {
    const m = new Map<string, GrepHit[]>()
    for (const h of res?.hits ?? []) m.set(h.path, [...(m.get(h.path) ?? []), h])
    return [...m]
  }, [res])
  const toggleBtn = (on: boolean, set: (v: boolean) => void, label: string, title: string) => (
    <button
      onClick={() => set(!on)}
      aria-pressed={on}
      title={title}
      className={cx(
        'grid h-5 min-w-5 place-items-center rounded px-0.5 font-mono text-[11px]',
        on ? 'bg-acc text-white' : 'text-ink3 hover:bg-sunken hover:text-ink',
      )}
    >
      {label}
    </button>
  )

  return (
    <>
      <div className="flex flex-col gap-1.5 p-1.5">
        <Field input={input} value={q} onChange={setQ} placeholder="Search the text of every file">
          {toggleBtn(caseSensitive, setCase, 'Aa', 'Match case')}
          {toggleBtn(word, setWord, 'W', 'Whole words')}
          {toggleBtn(regex, setRegex, '.*', 'Regular expression')}
        </Field>
        <input
          value={path}
          onChange={(e) => setPath(e.target.value)}
          placeholder="In paths containing… (src/, .tsx)"
          aria-label="Only in paths containing"
          spellCheck={false}
          className="h-7 rounded-md border border-line2 bg-surface px-2 text-[12px] outline-none placeholder:text-ink3 focus:border-acc"
        />
        {res && (
          <p className="flex items-center gap-1.5 px-0.5 text-[11px] text-ink3">
            {busy && <Loader2 size={11} className="animate-spin" />}
            {res.hits.length
              ? `${res.hits.length}${res.cut ? '+' : ''} ${res.hits.length === 1 ? 'match' : 'matches'} in ${groups.length} ${groups.length === 1 ? 'file' : 'files'}`
              : 'Nothing found'}
          </p>
        )}
        {!res && busy && (
          <p className="flex items-center gap-1.5 px-0.5 text-[11px] text-ink3">
            <Loader2 size={11} className="animate-spin" /> Searching…
          </p>
        )}
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {groups.map(([file, hits]) => (
          <div key={file} className="mb-1">
            <div className="flex min-w-0 items-baseline gap-2 px-2 py-1 text-[12px]" title={file}>
              <span className="shrink-0 font-medium">{file.slice(file.lastIndexOf('/') + 1)}</span>
              <span className="truncate text-[11px] text-ink3">
                {file.slice(0, Math.max(file.lastIndexOf('/'), 0))}
              </span>
              <span className="ml-auto text-[11px] text-ink3">{hits.length}</span>
            </div>
            {hits.map((h) => {
              const id = `${h.path}:${h.line}:${h.column}`
              return (
                <button
                  key={id}
                  onClick={() => {
                    setPicked(id)
                    onOpen({ path: h.path, line: h.line })
                  }}
                  className={cx(
                    'flex w-full min-w-0 items-baseline gap-2 rounded py-0.5 pr-2 pl-4 text-left font-mono text-[11.5px] hover:bg-sunken',
                    picked === id && 'bg-sunken',
                  )}
                >
                  <span className="w-8 shrink-0 text-right text-ink3 tabular-nums">{h.line}</span>
                  <span className="truncate text-ink2">
                    <Mark text={h.text} q={q} regex={regex} caseSensitive={caseSensitive} />
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}
