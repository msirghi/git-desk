// ⌘P on a project page: type part of a file's name, Enter opens it in the Files tab.
import { useEffect, useMemo, useState } from 'react'
import { FileText, Loader2, Search } from 'lucide-react'
import { cx } from '../../../../lib/format'
import { filesOf, findFiles, openFile } from '../../../../lib/repoFiles'
import { Dialog } from '../../../../ui/Dialog'
import { keys } from '../../../../lib/keyLabel'
import { asStrings, useStored } from '../../../../lib/storage'

const RECENT = (id: string) => `git-desk:quick-open:${id}`

export function QuickOpen({ repoId, repoName, onClose }: { repoId: string; repoName: string; onClose: () => void }) {
  const [files, setFiles] = useState<string[] | null>(null)
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const [recent, setRecent] = useStored<string[]>(RECENT(repoId), [], { parse: asStrings })

  useEffect(() => {
    let stale = false
    filesOf(repoId).then(
      (r) => !stale && setFiles(r.files),
      () => !stale && setFiles([]),
    )
    return () => {
      stale = true
    }
  }, [repoId])

  // nothing typed: the files you opened this way lately
  const list = useMemo(() => {
    if (!files) return []
    if (!q.trim()) return recent.filter((p) => files.includes(p))
    return findFiles(files, q, 50)
  }, [files, q, recent])
  const pick = (path: string | undefined) => {
    if (!path) return
    setRecent([path, ...recent.filter((p) => p !== path)].slice(0, 12))
    openFile(repoId, path)
    onClose()
  }

  return (
    <Dialog label="Go to file" place="top" onClose={onClose} className="mx-auto w-full max-w-xl">
      <div className="overflow-hidden rounded-xl border border-line2 bg-surface shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search size={15} className="shrink-0 text-ink3" />
          <input
            autoFocus
            // no list of past entries from the browser: its Esc would only close that list
            autoComplete="off"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setAt(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setAt((i) => Math.min(i + 1, list.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setAt((i) => Math.max(i - 1, 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                pick(list[at])
              }
            }}
            placeholder={`Go to a file in ${repoName}`}
            aria-label="File name"
            spellCheck={false}
            className="h-11 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink3"
          />
          {!files && <Loader2 size={14} className="shrink-0 animate-spin text-ink3" />}
        </div>
        <ul role="listbox" aria-label="Files" className="thin-scroll max-h-[50vh] overflow-y-auto p-1">
          {!q.trim() && list.length > 0 && (
            <li className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold tracking-wide text-ink3 uppercase">Recent</li>
          )}
          {list.map((path, i) => {
            const slash = path.lastIndexOf('/')
            return (
              <li
                key={path}
                role="option"
                aria-selected={i === at}
                ref={(el) => {
                  if (i === at) el?.scrollIntoView({ block: 'nearest' })
                }}
                onMouseMove={() => setAt(i)}
                onClick={() => pick(path)}
                className={cx(
                  'flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px]',
                  i === at && 'bg-sunken',
                )}
              >
                <FileText size={14} className="shrink-0 text-ink3" />
                <span className="shrink-0">{path.slice(slash + 1)}</span>
                <span className="truncate text-[12px] text-ink3">{path.slice(0, Math.max(slash, 0))}</span>
              </li>
            )
          })}
          {files && q.trim() && list.length === 0 && (
            <li className="px-2.5 py-2 text-[13px] text-ink3">No file is called that.</li>
          )}
          {files && !q.trim() && list.length === 0 && (
            <li className="px-2.5 py-2 text-[13px] text-ink3">
              Type part of a file's name: "pullpg" finds PullPage.tsx.
            </li>
          )}
        </ul>
        <p className="flex gap-3 border-t border-line px-3 py-1.5 text-[11px] text-ink3">
          <span>↑↓ to move</span>
          <span>{keys('↵')} to open</span>
          <span>esc to close</span>
        </p>
      </div>
    </Dialog>
  )
}
