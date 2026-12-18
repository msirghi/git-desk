import { useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { findFiles } from '../../../../../lib/repoFiles'
import { cx } from '../../../../../lib/format'
import { type Dir } from '../PathBar'
import { DirRows } from './DirRows'
import { Field } from '../Field'
import { withParents } from '../utils'

export function FilesPane({
  files,
  tree,
  q,
  setQ,
  input,
  open,
  onOpen,
}: {
  files: string[] | null
  tree: Dir | null
  q: string
  setQ: (v: string) => void
  input: React.RefObject<HTMLInputElement | null>
  open: string | null
  onOpen: (path: string) => void
}) {
  // the folders down to the open file start open, and open as the file changes (from the
  // path bar, a search hit, ⌘P)
  const [expanded, setExpanded] = useState<Set<string>>(() => withParents(new Set(), open))
  const [shown, setShown] = useState(open)
  if (shown !== open) {
    setShown(open)
    setExpanded((s) => withParents(s, open))
  }
  const pick = (path: string) => {
    setExpanded((s) => withParents(s, path))
    onOpen(path)
  }
  const query = q.trim().toLowerCase().replace(/\s+/g, '')
  const matches = useMemo(() => {
    if (!files || !query) return null
    return findFiles(files, query).map((path) => ({ path }))
  }, [files, query])
  const toggle = (path: string) =>
    setExpanded((s) => {
      const next = new Set(s)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  return (
    <>
      <div className="p-1.5">
        <Field
          input={input}
          value={q}
          onChange={setQ}
          placeholder="Find a file by name"
          onEnter={() => matches?.[0] && pick(matches[0].path)}
        />
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-1 pb-2 text-[13px]">
        {!files && (
          <p className="flex items-center gap-2 p-2 text-ink3">
            <Loader2 size={13} className="animate-spin" /> Listing files…
          </p>
        )}
        {matches &&
          (matches.length ? (
            matches.map(({ path }) => {
              const slash = path.lastIndexOf('/')
              return (
                <button
                  key={path}
                  onClick={() => pick(path)}
                  title={path}
                  className={cx(
                    'flex w-full min-w-0 items-baseline gap-2 rounded px-2 py-1 text-left hover:bg-sunken',
                    open === path && 'bg-sunken',
                  )}
                >
                  <span className="shrink-0">{path.slice(slash + 1)}</span>
                  <span className="truncate text-[11px] text-ink3">{path.slice(0, Math.max(slash, 0))}</span>
                </button>
              )
            })
          ) : (
            <p className="p-2 text-ink3">No file is called that.</p>
          ))}
        {!matches && tree && (
          <DirRows dir={tree} depth={0} expanded={expanded} toggle={toggle} open={open} onOpen={pick} />
        )}
      </div>
    </>
  )
}
